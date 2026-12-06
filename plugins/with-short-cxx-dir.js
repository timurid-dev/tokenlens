const { withAppBuildGradle } = require('expo/config-plugins')

module.exports = function withShortCxxDir(config) {
  return withAppBuildGradle(config, (c) => {
    const marker = 'buildStagingDirectory'
    if (c.modResults.contents.includes(marker)) return c
    c.modResults.contents = c.modResults.contents.replace(
      /\nandroid\s*\{/,
      (m) =>
        `${m}\n    if (System.getenv("TL_CXX_DIR")) {\n        externalNativeBuild { cmake { ${marker} = file(System.getenv("TL_CXX_DIR")) } }\n    }`,
    )
    return c
  })
}
