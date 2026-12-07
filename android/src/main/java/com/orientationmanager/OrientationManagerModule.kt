package com.orientationmanager

import android.app.Activity
import android.content.Context
import android.content.pm.ActivityInfo
import android.hardware.SensorManager
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Display
import android.view.OrientationEventListener
import android.view.Surface
import android.view.WindowManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import java.lang.ref.WeakReference
import kotlin.math.abs

// Named after the iOS interface: landscape-right is SCREEN_ORIENTATION_LANDSCAPE.
private val MASKS = mapOf(
  "portrait" to ActivityInfo.SCREEN_ORIENTATION_PORTRAIT,
  "portrait-upside-down" to ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT,
  "landscape" to ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE,
  "landscape-left" to ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE,
  "landscape-right" to ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE,
  "all-but-upside-down" to ActivityInfo.SCREEN_ORIENTATION_SENSOR,
  "all" to ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR,
)

/** Interface orientation for each counter-clockwise quarter turn away from a natural-portrait display. */
private val QUARTER_TURNS = listOf("portrait", "landscape-right", "portrait-upside-down", "landscape-left")

private const val SNAP_DEGREES = 30

class OrientationManagerModule(reactContext: ReactApplicationContext) :
  NativeOrientationManagerSpec(reactContext), LifecycleEventListener {

  private val mainHandler = Handler(Looper.getMainLooper())
  private val displayManager = reactContext.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager

  @Volatile private var interfaceOrientation: String = "portrait"
  @Volatile private var deviceOrientation: String = "unknown"

  private var listening = false

  private val displayListener = object : DisplayManager.DisplayListener {
    override fun onDisplayAdded(displayId: Int) = Unit
    override fun onDisplayRemoved(displayId: Int) = Unit
    override fun onDisplayChanged(displayId: Int) {
      if (displayId == currentDisplay()?.displayId) refreshInterfaceOrientation()
    }
  }

  private val sensorListener = object : OrientationEventListener(reactContext, SensorManager.SENSOR_DELAY_UI) {
    override fun onOrientationChanged(degrees: Int) {
      val next = deviceOrientationFor(degrees) ?: return
      if (next != deviceOrientation) {
        deviceOrientation = next
        emitOnDeviceOrientationChange(next)
      }
    }
  }

  override fun initialize() {
    super.initialize()
    reactApplicationContext.addLifecycleEventListener(this)
    UiThreadUtil.runOnUiThread {
      if (reactApplicationContext.currentActivity != null) onHostResume()
    }
  }

  override fun invalidate() {
    reactApplicationContext.removeLifecycleEventListener(this)
    UiThreadUtil.runOnUiThread { stopListening() }
    super.invalidate()
  }

  override fun onHostResume() {
    applyLock()
    startListening()
    refreshInterfaceOrientation()
  }

  override fun onHostPause() = stopListening()

  override fun onHostDestroy() = stopListening()

  private fun startListening() {
    if (listening) return
    listening = true
    displayManager.registerDisplayListener(displayListener, mainHandler)
    if (sensorListener.canDetectOrientation()) sensorListener.enable()
  }

  private fun stopListening() {
    if (!listening) return
    listening = false
    displayManager.unregisterDisplayListener(displayListener)
    sensorListener.disable()
  }

  private fun currentDisplay(): Display? {
    val activity = reactApplicationContext.currentActivity
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      activity?.display ?: displayManager.getDisplay(Display.DEFAULT_DISPLAY)
    } else {
      @Suppress("DEPRECATION")
      (reactApplicationContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay
    }
  }

  /** Quarter turns from a natural-portrait frame; tablets whose natural orientation is landscape start one turn in. */
  private fun orientationForQuarterTurns(turns: Int): String {
    val mode = currentDisplay()?.mode
    val naturalLandscape = mode != null && mode.physicalWidth > mode.physicalHeight
    return QUARTER_TURNS[(turns + if (naturalLandscape) 1 else 0) % 4]
  }

  private fun readInterfaceOrientation(): String {
    val turns = when (currentDisplay()?.rotation) {
      Surface.ROTATION_90 -> 1
      Surface.ROTATION_180 -> 2
      Surface.ROTATION_270 -> 3
      else -> 0
    }
    return orientationForQuarterTurns(turns)
  }

  /** [degrees] is the clockwise device rotation; returns null while between snap zones. */
  private fun deviceOrientationFor(degrees: Int): String? {
    if (degrees == OrientationEventListener.ORIENTATION_UNKNOWN) return "unknown"
    val nearest = ((degrees + 45) / 90) % 4
    val distance = abs(degrees - nearest * 90).let { minOf(it, 360 - it) }
    if (distance > SNAP_DEGREES) return null
    return orientationForQuarterTurns((4 - nearest) % 4)
  }

  private fun refreshInterfaceOrientation() {
    val next = readInterfaceOrientation()
    if (next != interfaceOrientation) {
      interfaceOrientation = next
      emitOnInterfaceOrientationChange(next)
    }
  }

  private fun applyLock() {
    val activity = reactApplicationContext.currentActivity ?: return
    val saved = baseline
    if (saved == null || saved.first.get() !== activity) {
      baseline = WeakReference(activity) to activity.requestedOrientation
    }
    val target = appliedMask?.let { MASKS.getValue(it) } ?: baseline!!.second
    if (activity.requestedOrientation != target) activity.requestedOrientation = target
  }

  private fun setLock(mask: String?) {
    UiThreadUtil.runOnUiThread {
      if (mask == appliedMask) return@runOnUiThread
      appliedMask = mask
      applyLock()
      emitOnLockChange(Arguments.createMap().apply {
        if (mask == null) putNull("mask") else putString("mask", mask)
      })
    }
  }

  override fun lock(mask: String) {
    if (mask !in MASKS) {
      Log.e(NAME, "unknown orientation mask '$mask'")
      return
    }
    setLock(mask)
  }

  override fun unlock() = setLock(null)

  override fun getInterfaceOrientation(): String =
    if (listening) interfaceOrientation else readInterfaceOrientation()

  override fun getDeviceOrientation(): String = deviceOrientation

  override fun getLockedMask(): String? = appliedMask

  override fun isAutoRotateEnabled(): Boolean =
    Settings.System.getInt(reactApplicationContext.contentResolver, Settings.System.ACCELEROMETER_ROTATION, 0) == 1

  companion object {
    const val NAME = NativeOrientationManagerSpec.NAME

    // Process-wide so a lock survives a JS reload.
    @Volatile private var appliedMask: String? = null

    /** The activity's own requestedOrientation before the first lock, restored on unlock. */
    private var baseline: Pair<WeakReference<Activity>, Int>? = null
  }
}
