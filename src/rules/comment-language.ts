/** @file Rule `comment-language`: comments are written in Spanish or English. */
import type { Rule } from "eslint";
import { commentBlocks, DIRECTIVE_PATTERN, locOf } from "./comments.js";

/** A language `comment-language` can require. */
type Language = "es" | "en";

/**
 * Function words that hardly ever show up in identifiers or in the jargon of the
 * other language. Words both languages use, such as "no", are in neither.
 */
const WORDS: Record<Language, Set<string>> = {
  en: new Set(
    (
      "the an and of to in on at is are was were be been this that these those with for from by it its " +
      "not when which what who should would will can could must we you they our your if then than there has have had " +
      "does did but so into only also just because while after before about without why how where yet still"
    ).split(" "),
  ),
  es: new Set(
    (
      "el la los las un una unos unas y o de del al en con por para que se es son fue ser está están lo le " +
      "les su sus este esta estos estas ese esa eso esto sí si pero sin como cuando donde ya más muy también solo " +
      "porque aunque mientras antes después hasta desde sobre entre cada hay va hace tiene sea ni nos acá"
    ).split(" "),
  ),
};

const ACCENT = /[áéíóúñ¿¡]/;

const ACCENT_WEIGHT = 2;

const DEFAULT_MIN_WORDS = 4;

const MIN_SCORE = 2;

/**
 * Keeps only the prose of a comment: code blocks, URLs, paths, JSDoc tags,
 * quotes and identifiers are often in another language than the sentence.
 * @param text - Raw comment content.
 * @returns The prose in lower case.
 */
function extractProse(text: string): string {
  return text
    .replaceAll(/```[\s\S]*?```|`[^`]*`/g, " ")
    .replaceAll(/(?:https?:\/\/|\.{0,2}\/)\S+/g, " ")
    .replace(/^\s*\*?\s*@example[\s\S]*$/m, " ")
    .replaceAll(/@\w+(?:\s+\{[^}]*\})?/g, " ")
    .replaceAll(/"[^"\n]*"|'[^'\n]*'/g, " ")
    .replaceAll(/\b\w*[_$.]\w*\b|\b[a-z]+[A-Z]\w*\b|\b[A-Z0-9_]{2,}\b/g, " ")
    .toLowerCase();
}

/**
 * Tells whether a comment is clearly written in a language, by counting function
 * words. Accents add to the Spanish score. It stays quiet when in doubt.
 * @param text - Comment content.
 * @param language - Language to look for.
 * @param minWords - Words of prose needed to have an opinion.
 * @returns `true` if the comment is in that language.
 * @example
 * isWrittenIn("Returns the path of the cache for this user", "en", 4); // true
 * isWrittenIn("El parser SÍ acepta comas al final", "en", 4); // false
 */
function isWrittenIn(text: string, language: Language, minWords: number): boolean {
  const prose = extractProse(text);
  const words = prose.match(/[a-záéíóúüñ]+/g) ?? [];

  if (words.length < minWords) return false;

  /**
   * Counts the function words of one language.
   * @param of - Language to count.
   * @returns How many words belong to it.
   */
  const hits = (of: Language) => words.filter((word) => WORDS[of].has(word)).length;
  const score = {
    en: hits("en"),
    es: hits("es") + (ACCENT.test(prose) ? ACCENT_WEIGHT : 0),
  };

  const other = language === "en" ? "es" : "en";

  return hits(language) > 0 && score[language] >= MIN_SCORE && score[language] > score[other] * 2;
}

/** Reports comments written in the language the repository does not use. */
export const commentLanguage: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    docs: { description: "Comments are written in the chosen language" },
    schema: {
      type: "array",
      items: [
        {
          type: "object",
          properties: {
            language: { enum: ["es", "en"] },
            minWords: { type: "integer", minimum: 1 },
          },
          required: ["language"],
          additionalProperties: false,
        },
      ],
      maxItems: 1,
    },
    messages: { wrongLanguage: "Comment in {{ found }}: write it in {{ expected }}." },
  },
  /**
   * Classifies each block of comments.
   * @param context - Rule context.
   * @returns The `Program` listener.
   * @throws {Error} If the `language` option is missing.
   */
  create(context) {
    const { language, minWords = DEFAULT_MIN_WORDS } = context.options[0] ?? {};

    if (language !== "es" && language !== "en") {
      throw new Error('comment-language needs the option { language: "es" | "en" }.');
    }

    const other = language === "es" ? "en" : "es";
    const names = { es: "Spanish", en: "English" };

    return {
      Program() {
        for (const { node, text } of commentBlocks(context)) {
          if (DIRECTIVE_PATTERN.test(text) || !isWrittenIn(text, other, minWords)) continue;
          context.report({
            loc: locOf(node),
            messageId: "wrongLanguage",
            data: { found: names[other], expected: names[language as Language] },
          });
        }
      },
    };
  },
};
