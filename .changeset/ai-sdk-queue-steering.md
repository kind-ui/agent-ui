---
"@kind-ui/agent-ui": minor
---

Queue and steer messages while a turn runs, on the AI SDK's own queue and steering:

- Make the chat with `experimental_queue: true` and pass `queue` to `ChatComposer` (Web Components: `bindChat(chat, { queue: true })`). The composer stays open while a turn runs: Send reads "Queue", and what's sent waits in a Queue docked in the composer with Send now, Edit and Remove, which call `experimental_sendQueuedMessageNow` and `experimental_removeQueuedMessage`. Edit puts the text back in the composer; sent again, it goes last.
- Pass `steer(text, { id })`, which posts to a route that hands the text to the running turn's `experimental_createSteering()` object (or `HarnessAgent`'s `experimental_steer`), for Steer and Stop and send. A steer shows in the conversation as your turn, "Steering…", until the run reads it, then becomes the turn the `steering-message` part makes, in place. A turn that ends first leaves it "Not sent", with Retry.
- Retry on a failed answer keeps what's queued and sends it after, though the AI SDK clears its queue when it regenerates.
- `ChatActions` gains `removeQueued`, `sendQueuedNow`, `editQueued`, `steer`, `stopAndSend` and `resend`; `view.actions(chat, { queue, steer })` takes the composer's options, `view.read(chat).queued` lists the queue as Queue's items, and `view.subscribe` tells a binding when a steer changes what it shows. `ChatLike` gains the optional `experimental_*` queue members. `liveActions` and `composerSends` help a binding of your own.
- Composer gains `steerModes`, the ways to send while a turn runs that your host has; Stop and send is offered by default only when it has `"steer"`.
