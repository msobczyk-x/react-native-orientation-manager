# Contributing

Contributions are always welcome, no matter how large or small!

We want this community to be friendly and respectful to each other. Please follow it in all your interactions with the project. Before contributing, please read the [code of conduct](./CODE_OF_CONDUCT.md).

## Development workflow

This project is a monorepo managed using [Yarn workspaces](https://yarnpkg.com/features/workspaces). It contains the following packages:

- The library package in the root directory.
- An example app in the `example/` directory.

To get started with the project, make sure you have the correct version of [Node.js](https://nodejs.org/) installed. See the [`.nvmrc`](./.nvmrc) file for the version used in this project.

Run `yarn` in the root directory to install the required dependencies for each package:

```sh
yarn
```

> Since the project relies on Yarn workspaces, you cannot use [`npm`](https://github.com/npm/cli) for development without manually migrating.

The [example app](/example/) demonstrates usage of the library. You need to run it to test any changes you make.

It is configured to use the local version of the library, so any changes you make to the library's source code will be reflected in the example app. Changes to the library's JavaScript code will be reflected in the example app without a rebuild, but native code changes will require a rebuild of the example app.

If you want to use Android Studio or Xcode to edit the native code, you can open the `example/android` or `example/ios` directories respectively in those editors. To edit the Objective-C or Swift files, open `example/ios/OrientationManagerExample.xcworkspace` in Xcode and find the source files at `Pods > Development Pods > react-native-orientation-manager`.

To edit the Java or Kotlin files, open `example/android` in Android studio and find the source files at `react-native-orientation-manager` under `Android`.

You can use various commands from the root directory to work with the project.

To start the packager:

```sh
yarn example start
```

To run the example app on Android:

```sh
yarn example android
```

To run the example app on iOS:

```sh
yarn example ios
```

Make sure your code passes TypeScript:

```sh
yarn typecheck
```

To check for linting errors, run the following:

```sh
yarn lint
```

To fix formatting errors, run the following:

```sh
yarn lint --fix
```

### End-to-end tests

The e2e suite in `example/e2e` drives the example app on a booted iOS simulator or Android emulator with [e2e](https://e2e.com/docs). It covers every public API: each lock mask with the device held each way, lock-to-lock and unlock transitions, rotation while locked, `useOrientationLock` stacking, listeners, getters, JS reloads, and Android's auto-rotate setting.

1. Start Metro and install the example app on the device: `yarn example start`, then `yarn example ios` or `yarn example android`.
2. Check the setup with `yarn example e2e doctor`.
3. Run the suite with `yarn e2e:ios` or `yarn e2e:android`.

When several simulators or emulators are booted, pick one with `E2E_IOS_DEVICE` or `E2E_ANDROID_DEVICE` (a name, UDID, or serial). To run some tests, pass `--grep`, for example `yarn e2e:ios --grep stacking`. Failure traces and screenshots go to `example/.e2e/results`.

What each platform should show lives in `example/e2e/expectations.ts`. Change that table only when the documented behavior changes, never to match a failing run.

Rotating the Android emulator from a test turns the system auto-rotate setting off. Turn it back on in Settings afterwards if you need it.

### Scripts

The `package.json` file contains various scripts for common tasks:

- `yarn`: setup project by installing dependencies.
- `yarn typecheck`: type-check files with TypeScript.
- `yarn lint`: lint files with [ESLint](https://eslint.org/).
- `yarn example start`: start the Metro server for the example app.
- `yarn example android`: run the example app on Android.
- `yarn example ios`: run the example app on iOS.
- `yarn e2e:ios` / `yarn e2e:android`: run the e2e suite on a booted simulator or emulator.

### Sending a pull request

> **Working on your first pull request?** You can learn how from this _free_ series: [How to Contribute to an Open Source Project on GitHub](https://app.egghead.io/playlists/how-to-contribute-to-an-open-source-project-on-github).

When you're sending a pull request:

- Prefer small pull requests focused on one change.
- Verify that linters and tests are passing.
- Review the documentation to make sure it looks good.
- Follow the pull request template when opening a pull request.
- For pull requests that change the API or implementation, discuss with maintainers first by opening an issue.
