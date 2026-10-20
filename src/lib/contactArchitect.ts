// The "contact an architect" card is its own DSL card type (`contact|<label>`
// — see prompts/show-llm-system-prompt.md §3), not a `feature`/
// `component` card carrying a magic `query` value. A card *type* is a
// structural token the show-LLM already reliably keeps stable (the same way
// it never garbles `component`/`feature`), whereas a fixed literal buried
// inside a free-text field it's told to "mirror the visitor's language" in
// is exactly the kind of thing an LLM drifts on — which is what let this
// card's query leak through to Catherine as a chat message instead of
// opening the contact form.
const LEGACY_RESERVED_QUERY = 'contact:architect';

// Belt-and-suspenders fallback: even with the dedicated `contact` type, the
// show-LLM sometimes still emits this as an ordinary `feature`/`component`
// card whose label AND query are both natural-language human-handoff phrasing
// (e.g. text "Talk to a Thoughtworks architect to explore further", query
// "Contact an architect") — neither the `contact` type nor the exact legacy
// literal above catches that. This regex recognizes the intent regardless of
// exact wording, so the card still opens the modal instead of round-tripping
// through Catherine as a chat message that never surfaces the form.
const CONTACT_INTENT_RE =
  /\b(?:contact|talk to|speak (?:with|to)|connect(?: you| me)? with|reach out to|get in touch with|set up (?:a |some )?(?:time|call|meeting)(?: with)?|schedule (?:a |some )?(?:time|call|meeting)(?: with)?)\b[\s\S]{0,60}\b(?:architect|thoughtworks team|the team|our team|sales|someone|a person)\b/i;

export function isContactArchitectCard(
  card?: { type?: string; text?: string; name?: string; query?: string | null } | null,
): boolean {
  if (!card) return false;
  if (card.type === 'contact') return true;
  // Legacy fallback: an older prompt/cache may still emit the pre-DSL-type
  // reserved literal on a `feature`/`component` card's `query` field.
  if (card.query?.trim().toLowerCase() === LEGACY_RESERVED_QUERY) return true;
  const haystack = [card.text, card.name, card.query].filter(Boolean).join(' ');
  return CONTACT_INTENT_RE.test(haystack);
}

// A scene made of nothing but the contact card is the show-LLM's answer to a
// direct "put me in touch" request (prompts/show-llm-system-prompt.md §2 rule
// 8(b)), so the client opens the contact form instead of rendering the scene.
export function isContactOnlyScene(
  cards?: ReadonlyArray<Parameters<typeof isContactArchitectCard>[0]> | null,
): boolean {
  return !!cards && cards.length > 0 && cards.every((card) => isContactArchitectCard(card));
}
