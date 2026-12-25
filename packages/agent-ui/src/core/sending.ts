// Composers whose send is in flight, which announced "Sending". A conversation's activity doesn't announce a response
// one of them started, so the two never speak over each other.
const sending = new Set<object>();

export const noteSending = (owner: object, inFlight: boolean): void => {
  if (inFlight) sending.add(owner);
  else sending.delete(owner);
};

export const isSending = (): boolean => sending.size > 0;
