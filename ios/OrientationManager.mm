#import "OrientationManager.h"

#import <React/RCTLog.h>
#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <os/lock.h>

#include <atomic>

// landscape-left/right follow UIInterfaceOrientation. A device held in
// UIDeviceOrientationLandscapeLeft shows UIInterfaceOrientationLandscapeRight.

static NSDictionary<NSString *, NSNumber *> *OMMaskTable(void)
{
  static NSDictionary *table;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    table = @{
      @"portrait" : @(UIInterfaceOrientationMaskPortrait),
      @"portrait-upside-down" : @(UIInterfaceOrientationMaskPortraitUpsideDown),
      @"landscape" : @(UIInterfaceOrientationMaskLandscape),
      @"landscape-left" : @(UIInterfaceOrientationMaskLandscapeLeft),
      @"landscape-right" : @(UIInterfaceOrientationMaskLandscapeRight),
      @"all-but-upside-down" : @(UIInterfaceOrientationMaskAllButUpsideDown),
      @"all" : @(UIInterfaceOrientationMaskAll),
    };
  });
  return table;
}

static NSString *OMInterfaceName(UIInterfaceOrientation orientation)
{
  switch (orientation) {
    case UIInterfaceOrientationPortraitUpsideDown:
      return @"portrait-upside-down";
    case UIInterfaceOrientationLandscapeLeft:
      return @"landscape-left";
    case UIInterfaceOrientationLandscapeRight:
      return @"landscape-right";
    default:
      return @"portrait";
  }
}

static NSString *OMDeviceName(UIDeviceOrientation orientation)
{
  switch (orientation) {
    case UIDeviceOrientationPortrait:
      return @"portrait";
    case UIDeviceOrientationPortraitUpsideDown:
      return @"portrait-upside-down";
    case UIDeviceOrientationLandscapeLeft:
      return @"landscape-right";
    case UIDeviceOrientationLandscapeRight:
      return @"landscape-left";
    case UIDeviceOrientationFaceUp:
      return @"face-up";
    case UIDeviceOrientationFaceDown:
      return @"face-down";
    default:
      return @"unknown";
  }
}

#pragma mark - Shared state (read from the JS thread, written on main)

static os_unfair_lock sStateLock = OS_UNFAIR_LOCK_INIT;
static NSString *sLockedMaskName;
static UIInterfaceOrientationMask sLockedMask;
static NSString *sInterfaceOrientation = @"portrait";
static NSString *sDeviceOrientation = @"unknown";

static void OMWithState(void (^block)(void))
{
  os_unfair_lock_lock(&sStateLock);
  block();
  os_unfair_lock_unlock(&sStateLock);
}

static UIInterfaceOrientationMask OMLockedMask(void)
{
  __block UIInterfaceOrientationMask mask;
  OMWithState(^{ mask = sLockedMask; });
  return mask;
}

#pragma mark - App delegate hook

static UIInterfaceOrientationMask OMInfoPlistMask(void)
{
  NSDictionary *info = NSBundle.mainBundle.infoDictionary;
  NSArray<NSString *> *names = nil;
  if (UIDevice.currentDevice.userInterfaceIdiom == UIUserInterfaceIdiomPad) {
    names = info[@"UISupportedInterfaceOrientations~ipad"];
  }
  names = names ?: info[@"UISupportedInterfaceOrientations"];
  NSDictionary *byName = @{
    @"UIInterfaceOrientationPortrait" : @(UIInterfaceOrientationMaskPortrait),
    @"UIInterfaceOrientationPortraitUpsideDown" : @(UIInterfaceOrientationMaskPortraitUpsideDown),
    @"UIInterfaceOrientationLandscapeLeft" : @(UIInterfaceOrientationMaskLandscapeLeft),
    @"UIInterfaceOrientationLandscapeRight" : @(UIInterfaceOrientationMaskLandscapeRight),
  };
  UIInterfaceOrientationMask mask = 0;
  for (NSString *name in names) {
    mask |= [byName[name] unsignedIntegerValue];
  }
  return mask ?: UIInterfaceOrientationMaskAllButUpsideDown;
}

typedef UIInterfaceOrientationMask (*OMSupportedOrientationsIMP)(id, SEL, UIApplication *, UIWindow *);

// UIKit asks the app delegate even in SceneDelegate apps, so the lock hooks in there.
static void OMInstallDelegateHook(void)
{
  id<UIApplicationDelegate> delegate = UIApplication.sharedApplication.delegate;
  if (delegate == nil) {
    return;
  }
  Class cls = object_getClass(delegate);
  static NSMutableSet<Class> *hooked;
  if (hooked == nil) {
    hooked = [NSMutableSet new];
  }
  if ([hooked containsObject:cls]) {
    return;
  }
  [hooked addObject:cls];

  SEL sel = @selector(application:supportedInterfaceOrientationsForWindow:);
  Method existing = class_getInstanceMethod(cls, sel);
  if (existing != NULL) {
    auto original = (OMSupportedOrientationsIMP)method_getImplementation(existing);
    IMP wrapper = imp_implementationWithBlock(^UIInterfaceOrientationMask(id me, UIApplication *a, UIWindow *w) {
      UIInterfaceOrientationMask locked = OMLockedMask();
      return locked != 0 ? locked : original(me, sel, a, w);
    });
    // Add on the concrete class when the method is inherited so the superclass stays untouched.
    if (!class_addMethod(cls, sel, wrapper, method_getTypeEncoding(existing))) {
      method_setImplementation(existing, wrapper);
    }
    return;
  }

  UIInterfaceOrientationMask plistMask = OMInfoPlistMask();
  IMP added = imp_implementationWithBlock(^UIInterfaceOrientationMask(id me, UIApplication *a, UIWindow *w) {
    UIInterfaceOrientationMask locked = OMLockedMask();
    return locked != 0 ? locked : plistMask;
  });
  struct objc_method_description desc =
      protocol_getMethodDescription(@protocol(UIApplicationDelegate), sel, NO, YES);
  class_addMethod(cls, sel, added, desc.types);

  // Re-set so UIApplication re-caches delegate methods; the retain offsets its release on replace.
  UIApplication *app = UIApplication.sharedApplication;
  CFBridgingRetain(delegate);
  app.delegate = nil;
  app.delegate = delegate;
}

#pragma mark - Scene helpers

static UIWindowScene *OMActiveWindowScene(void)
{
  UIWindowScene *fallback = nil;
  for (UISceneActivationState state :
       {UISceneActivationStateForegroundActive, UISceneActivationStateForegroundInactive, UISceneActivationStateBackground}) {
    for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
      if (![scene isKindOfClass:UIWindowScene.class]) {
        continue;
      }
      fallback = fallback ?: (UIWindowScene *)scene;
      if (scene.activationState == state) {
        return (UIWindowScene *)scene;
      }
    }
  }
  return fallback;
}

static UIWindow *OMWindow(UIWindowScene *scene)
{
  for (UIWindow *window in scene.windows) {
    if (window.isKeyWindow) {
      return window;
    }
  }
  return scene.windows.firstObject;
}

@interface OrientationManager () <RCTInvalidating>
@end

@implementation OrientationManager {
  UIWindowScene *_observedScene;
  std::atomic<bool> _invalidated;
}

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (instancetype)init
{
  if (self = [super init]) {
    RCTAssertMainQueue();
    OMInstallDelegateHook();
    [UIDevice.currentDevice beginGeneratingDeviceOrientationNotifications];
    NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
    [center addObserver:self
               selector:@selector(deviceOrientationDidChange)
                   name:UIDeviceOrientationDidChangeNotification
                 object:nil];
    [center addObserver:self selector:@selector(sceneDidActivate) name:UISceneDidActivateNotification object:nil];
    NSString *device = OMDeviceName(UIDevice.currentDevice.orientation);
    OMWithState(^{ sDeviceOrientation = device; });
    [self observeScene:OMActiveWindowScene()];
    [self refreshInterfaceOrientation];
  }
  return self;
}

- (void)invalidate
{
  _invalidated = true;
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSNotificationCenter.defaultCenter removeObserver:self];
    [self observeScene:nil];
    [UIDevice.currentDevice endGeneratingDeviceOrientationNotifications];
  });
}

#pragma mark - Observation (main queue)

- (void)observeScene:(UIWindowScene *)scene
{
  if (scene == _observedScene) {
    return;
  }
  if (@available(iOS 16.0, *)) {
    [_observedScene removeObserver:self forKeyPath:@"effectiveGeometry"];
    [scene addObserver:self forKeyPath:@"effectiveGeometry" options:0 context:nil];
  }
  _observedScene = scene;
}

- (void)observeValueForKeyPath:(NSString *)keyPath
                      ofObject:(id)object
                        change:(NSDictionary *)change
                       context:(void *)context
{
  [self refreshInterfaceOrientation];
}

- (void)sceneDidActivate
{
  [self observeScene:OMActiveWindowScene()];
  [self refreshInterfaceOrientation];
}

- (void)deviceOrientationDidChange
{
  NSString *device = OMDeviceName(UIDevice.currentDevice.orientation);
  __block BOOL changed;
  OMWithState(^{
    changed = ![sDeviceOrientation isEqualToString:device];
    sDeviceOrientation = device;
  });
  if (changed && !_invalidated) {
    [self emitOnDeviceOrientationChange:device];
  }
  // iOS 15 has no effectiveGeometry KVO; read the interface after the rotation starts.
  dispatch_async(dispatch_get_main_queue(), ^{ [self refreshInterfaceOrientation]; });
}

- (void)refreshInterfaceOrientation
{
  UIWindowScene *scene = _observedScene ?: OMActiveWindowScene();
  if (scene == nil) {
    return;
  }
  UIInterfaceOrientation orientation;
  if (@available(iOS 16.0, *)) {
    orientation = scene.effectiveGeometry.interfaceOrientation;
  } else {
    orientation = scene.interfaceOrientation;
  }
  NSString *name = OMInterfaceName(orientation);
  __block BOOL changed;
  OMWithState(^{
    changed = ![sInterfaceOrientation isEqualToString:name];
    sInterfaceOrientation = name;
  });
  if (changed && !_invalidated) {
    [self emitOnInterfaceOrientationChange:name];
  }
}

#pragma mark - Applying a lock (main queue)

- (void)applyMaskName:(NSString *)maskName
{
  UIInterfaceOrientationMask mask = maskName ? [OMMaskTable()[maskName] unsignedIntegerValue] : 0;
  __block BOOL changed;
  OMWithState(^{
    changed = sLockedMask != mask;
    sLockedMask = mask;
    sLockedMaskName = maskName;
  });
  if (!changed) {
    return;
  }
  if (!_invalidated) {
    [self emitOnLockChange:@{@"mask" : maskName ?: (id)NSNull.null}];
  }

  UIWindowScene *scene = OMActiveWindowScene();
  if (@available(iOS 16.0, *)) {
    for (UIViewController *vc = OMWindow(scene).rootViewController; vc != nil; vc = vc.presentedViewController) {
      [vc setNeedsUpdateOfSupportedInterfaceOrientations];
    }
    UIInterfaceOrientationMask request = mask;
    if (mask == 0 && scene != nil) {
      // Unlocking doesn't rotate by itself until the device moves, so turn the UI to match the device now.
      __block NSString *device;
      OMWithState(^{ device = sDeviceOrientation; });
      UIApplication *app = UIApplication.sharedApplication;
      UIInterfaceOrientationMask allowed = [app.delegate application:app
                             supportedInterfaceOrientationsForWindow:OMWindow(scene)];
      request = [OMMaskTable()[device] unsignedIntegerValue] & allowed;
    }
    if (request != 0 && scene != nil) {
      auto preferences = [[UIWindowSceneGeometryPreferencesIOS alloc] initWithInterfaceOrientations:request];
      [scene requestGeometryUpdateWithPreferences:preferences
                                     errorHandler:^(NSError *error) {
                                       RCTLogWarn(@"[OrientationManager] %@ failed: %@",
                                                  maskName ? [NSString stringWithFormat:@"lock('%@')", maskName] : @"unlock()",
                                                  error);
                                     }];
    }
  } else {
    if (mask != 0 && !(mask & (1 << scene.interfaceOrientation))) {
      UIDeviceOrientation target = UIDeviceOrientationPortrait;
      if (mask & UIInterfaceOrientationMaskLandscapeRight) {
        target = UIDeviceOrientationLandscapeLeft;
      } else if (mask & UIInterfaceOrientationMaskLandscapeLeft) {
        target = UIDeviceOrientationLandscapeRight;
      } else if (mask & UIInterfaceOrientationMaskPortraitUpsideDown) {
        target = UIDeviceOrientationPortraitUpsideDown;
      }
      [UIDevice.currentDevice setValue:@(target) forKey:@"orientation"];
    }
    [UIViewController attemptRotationToDeviceOrientation];
  }
  [self refreshInterfaceOrientation];
}

#pragma mark - NativeOrientationManagerSpec

- (void)lock:(NSString *)mask
{
  if (OMMaskTable()[mask] == nil) {
    RCTLogError(@"[OrientationManager] unknown orientation mask '%@'", mask);
    return;
  }
  dispatch_async(dispatch_get_main_queue(), ^{ [self applyMaskName:mask]; });
}

- (void)unlock
{
  dispatch_async(dispatch_get_main_queue(), ^{ [self applyMaskName:nil]; });
}

- (NSString *)getInterfaceOrientation
{
  __block NSString *value;
  OMWithState(^{ value = sInterfaceOrientation; });
  return value;
}

- (NSString *)getDeviceOrientation
{
  __block NSString *value;
  OMWithState(^{ value = sDeviceOrientation; });
  return value;
}

- (NSString *_Nullable)getLockedMask
{
  __block NSString *value;
  OMWithState(^{ value = sLockedMaskName; });
  return value;
}

- (NSNumber *)isAutoRotateEnabled
{
  return @YES;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeOrientationManagerSpecJSI>(params);
}

+ (NSString *)moduleName
{
  return @"OrientationManager";
}

@end
