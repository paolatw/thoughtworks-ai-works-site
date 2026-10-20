/**
 * openContactForm — Open the "Contact a Thoughtworks architect" form.
 *
 * Called by Catherine when the visitor directly asks to contact Thoughtworks,
 * the team, an architect, sales or a person, so the request is answered with
 * the form itself instead of a scene of cards to tap through. See
 * handleContactRequest in voice-session-store for what happens to the scene.
 *
 * Registered as window.__siteFunctions.openContactForm
 * The voice agent can call this via the callSiteFunction RPC.
 */
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

export default function openContactForm(): { success: boolean } {
  useVoiceSessionStore.getState().handleContactRequest();
  return { success: true };
}
