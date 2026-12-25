# Local LLMs

Local models are the hardest case, because you cannot hand them a 14,000 file
library and expect them to find anything. They need a short, pre-filtered
context and a narrow instruction.

The rule: **do the search yourself, then give the model the result.** A 7B model
with four relevant filenames and one image beats a 70B model with the whole index.

## Contents

| File | Use |
| :--- | :--- |
| `system-prompt.md` | The system prompt, short enough to survive a small context window |
| `context-packs.md` | How to build a 1-2k token context pack per task with the CLI |

## Which local setup this targets

Anything that can hold a 4k token context and see one image: llama.cpp with a
vision model, Ollama with a vision model, LM Studio, or a local model behind an
OpenAI-compatible endpoint.

If your local model has no vision, skip the images and give it the extracted
style description instead — that is what `context-packs.md` is for.

## What local models are actually good at here

- Naming and structuring a layout from a description you already extracted.
- Writing the Luau for a screen once the tokens and the structure are decided.
- Turning a written breakdown into a `ModuleScript` palette table.

## What they are not good at

- Choosing a visual direction. They will default to the most average thing in
  their training data.
- Judging an image. A local vision model will describe a shop screen as "a menu
  with buttons" and miss everything that makes it good.
- Remembering conventions across a long session. Assume nothing survives past
  the current prompt.

So: the human (or the larger model) picks the direction and extracts the rules.
The local model implements.
