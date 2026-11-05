/**
 * Regla de capas del monorepo (docs/ARCHITECTURE.md, tabla de paquetes).
 * Una regla "forbidden" por restriccion de la tabla.
 * @type {import("dependency-cruiser").IConfiguration}
 */
const FRAMEWORKS_UI =
  "(^|/|@)(react|react-dom|react-native|@types/react|pixi\\.js|@pixi|electron)(/|@|$)";
const REACT_ONLY = "(^|/|@)(react|react-dom|@types/react)(/|@|$)";
const PIXI_ONLY = "(^|/|@)(pixi\\.js|@pixi)(/|@|$)";

module.exports = {
  forbidden: [
    {
      name: "protocol-sin-internas",
      comment: "protocol no importa nada del proyecto",
      severity: "error",
      from: { path: "^packages/protocol" },
      to: {
        path: "^packages/(game-core|net-node|effects-vm|assets-runtime|world|ui)/|^tools/|^apps/|@dc/",
      },
    },
    {
      name: "protocol-sin-frameworks",
      comment: "protocol no importa React, Pixi ni Electron",
      severity: "error",
      from: { path: "^packages/protocol" },
      to: { path: FRAMEWORKS_UI },
    },
    {
      name: "protocol-sin-node",
      comment: "protocol no usa modulos node:* ni core",
      severity: "error",
      from: { path: "^packages/protocol" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "game-core-sin-frameworks",
      comment: "game-core no importa React, Pixi ni Electron",
      severity: "error",
      from: { path: "^packages/game-core" },
      to: { path: FRAMEWORKS_UI },
    },
    {
      name: "game-core-solo-protocol",
      comment: "game-core solo importa @dc/protocol del proyecto",
      severity: "error",
      from: { path: "^packages/game-core" },
      to: {
        path: "^packages/(net-node|effects-vm|assets-runtime|world|ui)/|^tools/|^apps/|@dc/(net-node|effects-vm|assets-runtime|world|ui|oracle-proxy|bot|pipeline|desktop)",
      },
    },
    {
      name: "net-node-sin-frameworks",
      comment:
        "net-node no importa React, Pixi ni Electron (solo node:*, protocol y game-core)",
      severity: "error",
      from: { path: "^packages/net-node" },
      to: { path: FRAMEWORKS_UI },
    },
    {
      name: "net-node-solo-protocol-game-core",
      comment: "net-node solo importa protocol y game-core del proyecto",
      severity: "error",
      from: { path: "^packages/net-node" },
      to: {
        path: "^packages/(effects-vm|assets-runtime|world|ui)/|^tools/|^apps/|@dc/(effects-vm|assets-runtime|world|ui|oracle-proxy|bot|pipeline|desktop)",
      },
    },
    {
      name: "net-web-sin-frameworks",
      comment:
        "net-web no importa React, Pixi, Electron ni node:* (corre en el navegador)",
      severity: "error",
      from: { path: "^packages/net-web" },
      to: { path: FRAMEWORKS_UI },
    },
    {
      name: "net-web-sin-node",
      comment: "net-web no usa modulos node:* (WebSocket del navegador)",
      severity: "error",
      from: { path: "^packages/net-web" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "net-web-solo-protocol-game-core",
      comment: "net-web solo importa protocol y game-core del proyecto",
      severity: "error",
      from: { path: "^packages/net-web" },
      to: {
        path: "^packages/(net-node|effects-vm|assets-runtime|world|ui)/|^tools/|^apps/|@dc/(net-node|effects-vm|assets-runtime|world|ui|oracle-proxy|bot|pipeline|desktop|web)",
      },
    },
    {
      name: "effects-vm-sin-internas",
      comment: "effects-vm no importa nada del proyecto",
      severity: "error",
      from: { path: "^packages/effects-vm" },
      to: {
        path: "^packages/(protocol|game-core|net-node|assets-runtime|world|ui)/|^tools/|^apps/|@dc/(protocol|game-core|net-node|assets-runtime|world|ui|oracle-proxy|bot|pipeline|desktop)",
      },
    },
    {
      name: "effects-vm-sin-frameworks",
      comment: "effects-vm no importa DOM, React, Pixi ni Electron",
      severity: "error",
      from: { path: "^packages/effects-vm" },
      to: { path: FRAMEWORKS_UI },
    },
    {
      name: "effects-vm-sin-node",
      comment: "el codigo de effects-vm (src) no usa node:* (los tests RC si)",
      severity: "error",
      from: { path: "^packages/effects-vm/src" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "paquetes-sin-net-node",
      comment:
        "ningun paquete de packages/* (salvo el propio) importa net-node",
      severity: "error",
      from: {
        path: "^packages/(protocol|game-core|effects-vm|assets-runtime|world|ui)/",
      },
      to: { path: "^packages/net-node/|@dc/net-node" },
    },
    {
      name: "renderer-preload-sin-net-node",
      comment:
        "el renderer y el preload no importan net-node (Node en el main y herramientas)",
      severity: "error",
      from: { path: "^apps/desktop/src/(renderer|preload)/" },
      to: { path: "^packages/net-node/|@dc/net-node" },
    },
    {
      name: "renderer-sin-node-ni-electron",
      comment: "el renderer no importa node:* ni electron",
      severity: "error",
      from: { path: "^apps/desktop/src/renderer/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "renderer-sin-electron",
      comment: "el renderer no importa electron",
      severity: "error",
      from: { path: "^apps/desktop/src/renderer/" },
      to: { path: "(^|/)node_modules/electron(/|$)|^electron$" },
    },
    {
      name: "preload-solo-electron-y-shared",
      comment:
        "el preload solo importa electron, apps/desktop/src/shared, la subruta pura de transport y package.json",
      severity: "error",
      from: { path: "^apps/desktop/src/preload/" },
      to: {
        pathNot:
          "(^|/)node_modules/electron(/|$)|^apps/desktop/src/(preload|shared)/|^apps/desktop/package.json$|^packages/game-core/src/transport.ts$",
      },
    },
    {
      name: "web-solo-renderer-y-contrato",
      comment:
        "apps/web solo toma de apps/desktop el renderer, el contrato C2 (preload/api.ts, shared/ipc.ts), la query de la réplica (main/replayInfo.ts, sprint 39) y, en la config de Vite, assetsPath.ts",
      severity: "error",
      from: { path: "^apps/web/" },
      to: {
        path: "^apps/desktop/",
        pathNot:
          "^apps/desktop/src/renderer/|^apps/desktop/src/preload/api\\.ts$|^apps/desktop/src/shared/ipc\\.ts$|^apps/desktop/src/main/assetsPath\\.ts$|^apps/desktop/src/main/replayInfo\\.ts$",
      },
    },
    {
      name: "web-src-sin-node",
      comment: "el puente web (apps/web/src) corre en el navegador: sin node:*",
      severity: "error",
      from: { path: "^apps/web/src/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "web-src-sin-net-node",
      comment: "el navegador no tiene TCP: apps/web/src usa net-web",
      severity: "error",
      from: { path: "^apps/web/src/" },
      to: { path: "^packages/net-node/|@dc/net-node" },
    },
    {
      name: "web-config-sin-main",
      comment:
        "solo la config de Vite (apps/web/vite) puede tocar assetsPath.ts del main; el puente solo usa replayInfo.ts (query pura de la réplica, sprint 39)",
      severity: "error",
      from: { path: "^apps/web/(src|test)/" },
      to: {
        path: "^apps/desktop/src/main/",
        pathNot: "^apps/desktop/src/main/replayInfo\\.ts$",
      },
    },
    {
      name: "assets-runtime-sin-react",
      comment: "assets-runtime no importa React",
      severity: "error",
      from: { path: "^packages/assets-runtime" },
      to: { path: REACT_ONLY },
    },
    {
      name: "assets-runtime-solo-game-core",
      comment: "assets-runtime solo importa @dc/game-core del proyecto",
      severity: "error",
      from: { path: "^packages/assets-runtime" },
      to: {
        path: "^packages/(protocol|net-node|effects-vm|world|ui)/|^tools/|^apps/|@dc/(protocol|net-node|effects-vm|world|ui|oracle-proxy|bot|pipeline|desktop)",
      },
    },
    {
      name: "world-sin-protocol",
      comment: "world no conoce prefijos de paquete",
      severity: "error",
      from: { path: "^packages/world" },
      to: { path: "^packages/protocol/|@dc/protocol" },
    },
    {
      name: "world-sin-react",
      comment: "world no importa React",
      severity: "error",
      from: { path: "^packages/world" },
      to: { path: REACT_ONLY },
    },
    {
      name: "world-solo-core-assets",
      comment: "world solo importa game-core y assets-runtime del proyecto",
      severity: "error",
      from: { path: "^packages/world" },
      to: {
        path: "^packages/(net-node|ui)/|^tools/|^apps/|@dc/(net-node|ui|oracle-proxy|bot|pipeline|desktop)",
      },
    },
    {
      name: "ui-sin-protocol",
      comment: "ui no conoce prefijos de paquete",
      severity: "error",
      from: { path: "^packages/ui" },
      to: { path: "^packages/protocol/|@dc/protocol" },
    },
    {
      name: "ui-sin-pixi",
      comment: "ui no importa Pixi",
      severity: "error",
      from: { path: "^packages/ui" },
      to: { path: PIXI_ONLY },
    },
    {
      name: "ui-solo-game-core",
      comment: "ui solo importa @dc/game-core del proyecto",
      severity: "error",
      from: { path: "^packages/ui" },
      to: {
        path: "^packages/(net-node|effects-vm|world|assets-runtime)/|^tools/|^apps/|@dc/(net-node|effects-vm|world|assets-runtime|oracle-proxy|bot|pipeline|desktop)",
      },
    },
    {
      name: "oracle-proxy-solo-protocol",
      comment: "oracle-proxy solo importa @dc/protocol del proyecto",
      severity: "error",
      from: { path: "^tools/oracle-proxy" },
      to: {
        path: "^packages/(game-core|net-node|effects-vm|assets-runtime|world|ui)/|^tools/(bot|pipeline)/|^apps/|@dc/(game-core|net-node|effects-vm|assets-runtime|world|ui|bot|pipeline|desktop)",
      },
    },
    {
      name: "bot-sin-dom-ni-apps",
      comment: "bot solo importa protocol y game-core; nada de DOM ni Electron",
      severity: "error",
      from: { path: "^tools/bot" },
      to: {
        path:
          "^packages/(effects-vm|assets-runtime|world|ui)/|^tools/(oracle-proxy|pipeline)/|^apps/|@dc/(effects-vm|assets-runtime|world|ui|oracle-proxy|pipeline|desktop)|" +
          FRAMEWORKS_UI,
      },
    },
    {
      name: "pipeline-sin-internas",
      comment: "pipeline no importa nada del proyecto",
      severity: "error",
      from: { path: "^tools/pipeline" },
      to: { path: "^packages/|^tools/(oracle-proxy|bot)/|^apps/|@dc/" },
    },
    {
      name: "nadie-importa-pipeline",
      comment: "nada fuera de tools/pipeline importa @dc/pipeline",
      severity: "error",
      from: { pathNot: "^tools/pipeline" },
      to: { path: "^tools/pipeline/|@dc/pipeline" },
    },
    {
      name: "release-sin-internas",
      comment: "tools/release solo usa node:* y no importa nada del proyecto",
      severity: "error",
      from: { path: "^tools/release" },
      to: {
        path: "^packages/|^tools/(oracle-proxy|bot|pipeline|world-review)/|^apps/|@dc/",
      },
    },
    {
      name: "nadie-importa-release",
      comment: "nada fuera de tools/release importa @dc/release",
      severity: "error",
      from: { pathNot: "^tools/release" },
      to: { path: "^tools/release/|@dc/release" },
    },
    {
      name: "sin-ciclos",
      comment: "no se admiten dependencias circulares",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // out/: builds de electron-vite; packages/ui/build/: catálogo de Ladle (sprint 15, T4); apps/web/dist/: build web (sprint 36); apps/web/dist-test/: el de test:ui (sprint 39).
    exclude: { path: "(^|/)out/|^packages/ui/build/|^apps/web/dist(-test)?/" },
    tsConfig: { fileName: "tsconfig.base.json" },
  },
};
