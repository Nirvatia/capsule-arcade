# Pac-Man roadmap

[Design](DESIGN.md) · [Architecture](ARCHITECTURE.md) · [Project README](../../../README.md)

## Verification and release

- [ ] Play a full run on a phone. Check swipe and floating-stick steering, the action button, pause and the HUD on a narrow screen.
- [ ] Profile seasonal weather and the entrance to Hell on a low-end GPU. Compare Auto and fixed graphics tiers with the frame meter, including input latency. Check B-7 during the breach and escape.
- [ ] Play through the death and rebuild sequences and confirm the seasonal tunnel and secret arcade transitions in a normal run.

## Seasons

- [ ] Give the ability token, spent ability and refused activation distinct sounds. Play-test the timing and range of mask and shock under pursuit.
- [ ] Review the weaker maze layouts with the editor. Check route flow, tunnel access and food coverage.
- [ ] Listen to the FM pellet sounds under the siren, then check whether the energizer, fruit and ghost-eaten cues are distinct.
- [ ] Measure early cornering in the balance bot so its results cover skilled turns.

## Hell and station B-7

- [ ] Play Hell from the starting pickup through both splits and the finale. Evaluate food supply, weapon availability, the Maw's damage windows and the readability of the attack cues.
- [ ] Play B-7 from routine through breach, relay and escape. Check whether each objective is readable during pursuit and whether the escape is recoverable after contact. Use that playthrough to identify remaining HUD, transition and audio work.
- [ ] Finish the soundtrack replacement, starting with Hell and then B-7. Track briefs live in [OST.md](OST.md) and its linked documents.

## Repository cleanup

- [ ] Inventory the unwired Zone and Net code before pruning. Keep track of shared callers, including Hell's split ghosts.

## Later

- Consider a new boss world after the current two have had a full play and performance pass. It needs a distinct objective, a readable maze and continuous movement.
- Revisit lighting depth and post-processing after measuring the current scenes on target hardware.
