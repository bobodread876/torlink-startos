import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.13.0:1',
  releaseNotes: {
    en_US:
      'Separate storage and password actions. Use the browser terminal or switch to List. Your previous password and downloads are preserved.',
    es_ES:
      'Acciones separadas para el almacenamiento y la contraseña. Terminal y lista en el navegador. Se conservan los datos.',
    de_DE:
      'Speicherort und Passwort getrennt ändern. Terminal und Liste im Browser. Die Daten bleiben erhalten.',
    pl_PL:
      'Osobne ustawienia miejsca zapisu i hasła. Terminal i lista w przeglądarce. Dane zostają zachowane.',
    fr_FR:
      'Dossier et mot de passe se règlent séparément. Terminal et liste dans le navigateur. Données conservées.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
