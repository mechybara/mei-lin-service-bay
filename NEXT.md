# Next steps

Where work stopped on 24 December 2026.

To look at it: `npm install && npm run build && npm run preview`, then http://127.0.0.1:4173. For a phone on the same network, use `npm run preview -- --host`. Use a machine with a graphics card.

1. **Run `npm test` in one go.** The tests for the latest changes pass one by one, but the complete suite has not been run since the phone layout changed.
2. **Finish the walkthrough videos**, desktop and phone. They are recorded in slow motion, then have to be sped up and looked through.
3. **Fix the lamp behind two titles** in the order of service, on a phone with a notch held sideways. `quiet` in `src/stage/post.ts` sets how far the lamps go down behind the text.
4. **Try it on a real graphics card and real phones.** Speed, sharpness and the feel of dragging have only been seen with software rendering.
