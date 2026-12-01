# incoming/

Work staged for a skill that isn't committed yet. Nothing here is loaded as a skill: the generator only reads `skills/*/SKILL.md`, and a folder under `skills/` without a `SKILL.md` would break it.

- `premium-video-ad/`: the audio verifier (`tools/verify_audio.py`, with a self-test) and the Step 7 text for it. It waits for the full `premium-video-ad` skill (SKILL.md, the explainer playbook, the `living-diagram`, `year-map` and `storybook` engines, and `tools/pace.py`), which so far exists only in Andrew's local checkout. Apply `premium-video-ad/STEP-7-PATCH.md` when that lands, then delete this folder.
