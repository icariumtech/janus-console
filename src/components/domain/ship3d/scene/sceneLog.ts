/**
 * sceneLog: where the model path writes its warnings and errors (Phase 38, review IN-01).
 *
 * `drawableOf` and `Ship3DView` build the same model for the same input, so one fault used to be logged twice.
 * The probe now builds with `{ quiet: true }`; every other caller keeps the console. The sink only decides where
 * a message goes. It never changes what the model computes, and so never its key.
 */

export interface SceneLog {
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

/** The default: forwards every argument unchanged to the console, looked up at call time so a spy sees it. */
export const consoleLog: SceneLog = {
  warn: (...args) => console.warn(...args),
  error: (...args) => console.error(...args),
};

/** Drops every message. */
export const quietLog: SceneLog = {
  warn: () => {},
  error: () => {},
};

export interface SceneBuildOptions {
  /** Silence every warning and error of the build. Only a caller that probes the model sets it. */
  quiet?: boolean;
}

/** The sink for a build: quiet only on an explicit `quiet: true`, the console otherwise. */
export function sceneLogFor(options?: SceneBuildOptions): SceneLog {
  return options?.quiet === true ? quietLog : consoleLog;
}
