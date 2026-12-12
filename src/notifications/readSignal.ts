// LC1a review M1: a list that marked items read tells the counts still mounted underneath (the learner bell on Cá nhân stays mounted
// under FlowStack; the teacher sidebar count stays mounted beside the panel) to ask the server again. In memory only, no polling.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onNotificationsRead(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function announceNotificationsRead(): void {
  listeners.forEach(listener => { listener(); });
}
