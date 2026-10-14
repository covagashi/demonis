export const name = "@dc/bot";

export { type CliIo, resolvePassword, runCli } from "./cli";
export {
  type AdminOptions,
  AdminTimeoutError,
  admin,
} from "./flows/admin";
export {
  type DockerDeps,
  probeServerOnline,
  restartGameContainer,
} from "./flows/docker";
export {
  defaultPassword,
  type EnterWorldOptions,
  type EnterWorldResult,
  enterWorld,
} from "./flows/enterWorld";
export {
  DEFAULT_LOGIN,
  RawLoginError,
  type RawLoginOptions,
  type RawLoginResult,
  rawLogin,
} from "./flows/rawLogin";
export {
  HOME,
  ResetError,
  type ResetOptions,
  type ResetResult,
  type ResetStep,
  resetCharacter,
} from "./flows/resetCharacter";
export {
  type RestartMode,
  runSetup,
  type SetupDeps,
  type SetupRow,
  TEST_CHARACTERS,
} from "./flows/setup";
export {
  type BotHarness,
  type BotHarnessOptions,
  createBotHarness,
} from "./harness";
export { createJsonlSink } from "./jsonlSink";
export {
  type BotLog,
  createRecordingTransport,
  type LogEntry,
  type RecordingTransport,
} from "./recordingTransport";
export {
  type BotSession,
  type BotSessionOptions,
  createBotSession,
} from "./session";
export {
  lastLines,
  type WaitOptions,
  waitForLine,
  waitForPacket,
  waitForStatus,
} from "./waitFor";
