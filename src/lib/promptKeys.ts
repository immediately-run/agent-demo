// The prompt field is a multi-line textarea, so a pasted multi-paragraph prompt keeps
// its line breaks (a single-line input silently dropped them, and the model saw
// "rules.Requirements:- A …"). Enter still sends, the way it did on the input;
// Shift+Enter inserts a newline; an Enter that commits an IME composition sends
// nothing, or a Japanese or Chinese user would send half-typed text.

/** The slice of a keyboard event the decision reads. */
export interface PromptKey {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
}

/** Should this keydown send the prompt (and suppress the newline it would insert)? */
export function isSubmitKey(e: PromptKey): boolean {
  return e.key === 'Enter' && !e.shiftKey && !e.isComposing;
}
