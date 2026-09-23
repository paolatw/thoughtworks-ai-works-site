// The "contact an architect" card is its own DSL card type (`contact|<label>`
// — see public/prompts/show-llm-system-prompt.md §3), not a `feature`/
// `component` card carrying a magic `query` value. A card *type* is a
// structural token the show-LLM already reliably keeps stable (the same way
// it never garbles `component`/`feature`), whereas a fixed literal buried
// inside a free-text field it's told to "mirror the visitor's language" in
// is exactly the kind of thing an LLM drifts on — which is what let this
// card's query leak through to Catherine as a chat message instead of
// opening the contact form.
const LEGACY_RESERVED_QUERY = 'contact:architect';

export function isContactArchitectCard(card?: { type?: string; query?: string | null } | null): boolean {
  if (!card) return false;
  if (card.type === 'contact') return true;
  // Legacy fallback: an older prompt/cache may still emit the pre-DSL-type
  // reserved literal on a `feature`/`component` card's `query` field.
  return card.query?.trim().toLowerCase() === LEGACY_RESERVED_QUERY;
}
