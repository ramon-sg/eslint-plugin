/**
 * @file Re-exports @stylistic/eslint-plugin. Oxlint resolves a `jsPlugins` specifier from the path
 * of the config file, which in an isolated layout is a symlink that does not see
 * the dependencies; Node resolves this import from the real folder.
 */
// oxlint-disable-next-line import/no-default-export -- Oxlint loads a plugin from its default export
export { default } from "@stylistic/eslint-plugin";
