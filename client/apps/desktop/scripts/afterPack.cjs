/**
 * Hook `afterPack` de electron-builder (sprint 31, T1): fusibles de Electron en el binario ya
 * empaquetado, para las tres plataformas.
 *
 * - `RunAsNode`, `EnableNodeOptionsEnvironmentVariable` y `EnableNodeCliInspectArguments`
 *   desactivados: el binario no sirve de intérprete de Node ni acepta `--inspect`.
 * - `EnableEmbeddedAsarIntegrityValidation` activado (Electron solo lo comprueba en Windows y
 *   macOS), `OnlyLoadAppFromAsar` y `EnableCookieEncryption` activados.
 * - En macOS sin certificado los fusibles invalidan la firma ad hoc: se rehace con
 *   `resetAdHocDarwinSignature` (arm64 no arranca sin firma).
 */
const path = require("node:path");

/** Ejecutable que contiene los fusibles, según la plataforma del paquete. */
function executablePath(context) {
  const { appOutDir, packager, electronPlatformName } = context;
  const name = packager.appInfo.productFilename;
  switch (electronPlatformName) {
    case "darwin":
      return path.join(appOutDir, `${name}.app`);
    case "win32":
      return path.join(appOutDir, `${name}.exe`);
    default:
      return path.join(appOutDir, packager.executableName);
  }
}

/** Hay certificado de firma de macOS configurado por entorno. */
function hasMacCertificate(env) {
  return Boolean(env.CSC_LINK || env.CSC_NAME);
}

module.exports = async function afterPack(context) {
  const { flipFuses, FuseVersion, FuseV1Options } = await import(
    "@electron/fuses"
  );
  const darwinAdHoc =
    context.electronPlatformName === "darwin" &&
    !hasMacCertificate(process.env);
  await flipFuses(executablePath(context), {
    version: FuseVersion.V1,
    resetAdHocDarwinSignature: darwinAdHoc,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
    [FuseV1Options.EnableCookieEncryption]: true,
  });
};
