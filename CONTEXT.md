# Meowbit Pet Behavior

This context defines how Meowbit's cat poses and movement should read to the user.

## Language

**Alternating gait**:
The cat's left and right legs take turns through a walking or running cycle, while the cat remains in its side view.
_Avoid_: one-sided leg motion

**Walking lead-in**:
The cat starts each autonomous trip by walking for about 1–2 seconds; it runs only if the destination is still far away, and may jump as a separate spontaneous action.
_Avoid_: starting a trip at full speed

**Idle variation**:
While resting, the cat occasionally blinks, moves its ears or tail, or looks around; larger body-pose changes happen less often, with actions spaced at varied intervals rather than starting together.
_Avoid_: synchronized idle loop
