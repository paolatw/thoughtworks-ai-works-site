// Reserved DSL card `query` value (see the "contact an architect" card rules
// in public/prompts/show-llm-system-prompt.md §2/§3): the show-LLM emits this
// exact literal whenever it offers a human handoff, instead of a natural-
// language follow-up. Card click handlers check for it and open the contact
// form directly rather than sending it to Catherine as a chat message — which
// used to send the visitor into a conversational "take your details" loop.
export const CONTACT_ARCHITECT_QUERY = 'contact:architect';

export function isContactArchitectQuery(query?: string | null): boolean {
  return query?.trim().toLowerCase() === CONTACT_ARCHITECT_QUERY;
}
