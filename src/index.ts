/**
 * @file The plugin: every rule, and `configs.recommended` for ESLint flat
 * config. Oxlint loads it through `jsPlugins` and names it after `meta.name`.
 */
import type { ESLint, Linter } from "eslint";
import { commentLanguage } from "./rules/comment-language.js";
import { disableNeedsReason } from "./rules/disable-needs-reason.js";
import { noBodyComments } from "./rules/no-body-comments.js";
import { noHardcodedJsxText } from "./rules/no-hardcoded-jsx-text.js";
import { skippedTestNeedsIssue } from "./rules/skipped-test-needs-issue.js";
import { stubHeader } from "./rules/stub-header.js";
import { todoNeedsIssue } from "./rules/todo-needs-issue.js";

const recommended: Linter.Config = {};

const plugin = {
  meta: { name: "ramon-sg", version: "0.1.0" },
  rules: {
    "todo-needs-issue": todoNeedsIssue,
    "disable-needs-reason": disableNeedsReason,
    "skipped-test-needs-issue": skippedTestNeedsIssue,
    "stub-header": stubHeader,
    "comment-language": commentLanguage,
    "no-body-comments": noBodyComments,
    "no-hardcoded-jsx-text": noHardcodedJsxText,
  },
  configs: { recommended },
} satisfies ESLint.Plugin;

recommended.plugins = { "@ramon-sg": plugin };
recommended.rules = {
  "@ramon-sg/todo-needs-issue": "error",
  "@ramon-sg/disable-needs-reason": "error",
  "@ramon-sg/skipped-test-needs-issue": "error",
  "@ramon-sg/stub-header": "error",
};

// oxlint-disable-next-line import/no-default-export -- ESLint and Oxlint load a plugin from its default export
export default plugin;
