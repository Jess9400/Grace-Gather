// The church doors greet the person once each time the app starts.
let entered = false;
export function shouldShowEntrance() {
  return !entered;
}
export function markEntered() {
  entered = true;
}
// After the first-visit walk the doors are shown again, even if another
// account already went in during this app session.
export function showEntranceAgain() {
  entered = false;
}

let tourRequested: "first" | "explore" | null = null;
export function requestChurchTour(first = false) {
  tourRequested = first ? "first" : "explore";
}
export function consumeChurchTour() {
  const requested = tourRequested;
  tourRequested = null;
  return requested;
}
