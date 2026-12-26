// A lazily loaded part of a primitive reaches UI SDK's helpers through its host.
export const createLazy = (host) => {
  const controller = host.createInputController();
  return {
    focus: () => controller.focus(),
    attrs: (state, part) => ({ tabindex: part.api.lazy?.roving.tabIndex(state, part) }),
  };
};
