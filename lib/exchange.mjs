// Server-only domain module. Never import this file in a client component.
export const normalize = (name) => String(name).normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export function initialExchange(round = 1) {
  return { round, phase: "setup", members: [], assignments: {}, active: null };
}
function randomInt(n) {
  const limit = 4294967296 - (4294967296 % n);
  let value;
  do { value = crypto.getRandomValues(new Uint32Array(1))[0]; } while (value >= limit);
  return value % n;
}
export function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function assignGroup(group) {
  if (group.length < 2) throw new Error("At least two people are needed in each exchange.");
  let receivers;
  do { receivers = shuffle(group); } while (group.some((member, i) => member.id === receivers[i].id));
  return Object.fromEntries(group.map((member, i) => [member.id, receivers[i].id]));
}
export function publicState(state, revision = 0) {
  const members = state.members.map(member => ({id: member.id, name: member.name, done: member.done, hasWishlist: Boolean(member.wishlist), isHost: Boolean(member.isHost)}));
  return { round: state.round, phase: state.phase, members, active: null, revision, total: members.length, eventKey: state.resetMarker || 'initial' };
}
export function transition(previous, action, payload = {}) {
  let state = structuredClone(previous);
  let recipient;
  let recipientWishlist;
  let recipientWishlistHtml;
  // Preserve an unfinished turn created by the shared-device version.
  if (state.active) {
    const legacyMember = state.members.find(member => member.id === state.active);
    if (legacyMember) legacyMember.drawn = true;
    state.active = null;
  }
  const setupActions = ["add", "edit", "remove", "shuffle", "start"];
  if (setupActions.includes(action) && state.phase !== "setup") throw new Error("The guest list is already locked for this exchange.");
  if (action === "reset") {
    state = initialExchange();
  } else if (action === "host") {
    const member = state.members.find(member => member.id === payload.id);
    if (!member) throw new Error("Guest not found.");
    if (typeof payload.enabled !== 'boolean') throw new Error("Invalid host choice.");
    member.isHost = payload.enabled;
  } else if (action === "add" || action === "edit") {
    if (typeof payload.name !== "string" || /[\p{Cc}\p{Cf}]/u.test(payload.name)) throw new Error("Please enter a valid name.");
    const name = payload.name.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (!name || name.length > 40) throw new Error("Please enter a name between 1 and 40 characters.");
    if (state.members.some((member) => normalize(member.name) === normalize(name) && !(action === "edit" && member.id === payload.id))) throw new Error(`${name} is already on the list.`);
    if (payload.wishlist !== undefined && (typeof payload.wishlist !== "string" || payload.wishlist.length > 500 || /[\p{Cc}\p{Cf}]/u.test(payload.wishlist.replace(/[\n\r\t]/g, "")))) throw new Error("Please enter a wishlist of up to 500 characters without hidden control characters.");
    if (payload.wishlistHtml !== undefined && (typeof payload.wishlistHtml !== "string" || payload.wishlistHtml.length > 8000)) throw new Error("Please shorten your wishlist formatting and try again.");
    if (action === "add") {
      if (payload.isHost !== undefined && typeof payload.isHost !== 'boolean') throw new Error("Invalid host choice.");
      state.members.push({ id: crypto.randomUUID(), name, wishlist: payload.wishlist?.trim() || "", wishlistHtml: payload.wishlist?.trim() ? payload.wishlistHtml?.trim() || "" : "", done: false, isHost: payload.isHost === true });
    } else {
      const member = state.members.find((member) => member.id === payload.id);
      if (!member) throw new Error("Guest not found. Please refresh.");
      member.name = name;
      if (payload.wishlist !== undefined) {
        member.wishlist = payload.wishlist.trim();
        member.wishlistHtml = member.wishlist ? payload.wishlistHtml?.trim() || "" : "";
      }
    }
  } else if (action === "remove") {
    if (!state.members.some((member) => member.id === payload.id)) throw new Error("Guest not found.");
    state.members = state.members.filter((member) => member.id !== payload.id);
  } else if (action === "shuffle") {
    state.members = shuffle(state.members);
  } else if (action === "start") {
    if (state.members.length < 2) throw new Error("Add at least two guests before starting.");
    if (new Set(state.members.map((m) => normalize(m.name))).size !== state.members.length) throw new Error("Please remove duplicate names before starting.");
    state.assignments = assignGroup(state.members);
    state.phase = "drawing";
  } else if (action === "draw" || action === "result") {
    if (action === "draw" && state.phase !== "drawing") throw new Error("This exchange is not ready for a draw.");
    const member = state.members.find((m) => m.id === payload.id);
    if (action === "result") {
      if (!member?.done) throw new Error("Finish your draw before reopening your result.");
    } else {
      if (!member || member.done) throw new Error("Please select a guest who has not finished yet.");
      member.drawn = true;
    }
    const receiver = state.members.find((m) => m.id === state.assignments[member.id]);
    recipient = receiver?.name;
    if (!recipient) throw new Error("Your draw could not be recovered. Please contact the host.");
    recipientWishlist = receiver.wishlist || "";
    recipientWishlistHtml = receiver.wishlistHtml || "";
  } else if (action === "finish") {
    const member = state.members.find(member => member.id === payload.id);
    if (member?.done) return {state};
    if (state.phase !== "drawing" || !member?.drawn) throw new Error("There is no matching turn to finish.");
    member.done = true;
    if (state.members.every((m) => m.done)) state.phase = "complete";
  } else if (action === "next") {
    if (state.phase !== "complete") throw new Error("Finish this exchange before starting a new one.");
    state = initialExchange(state.round + 1);
  } else {
    throw new Error("Unknown action.");
  }
  return { state, recipient, recipientWishlist, recipientWishlistHtml };
}
