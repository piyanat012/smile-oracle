# Pre-Flight Automation Checks

**Date**: 2026-02-28
**Source**: OS-1 Session 1

### Lesson
When automating meta-rituals (like an Awakening) or moving deeply into a newly initialized environment, the environment's baseline state (OS, Git config, PATH variables) dictates the flow and success rate far more than the script's logic. 

**Anti-Pattern**:
Blindly running `git commit` in a newly initialized repo without checking `git config --get user.name` first, causing a failed step.
Blindly running `ghq` on a Windows host without verifying its presence.

**Solution**:
Always do a pre-flight assumption check for dependencies. If the environment is raw, assume nothing works, manually verify the toolchain, and gracefully fall back to native/vanilla alternatives (e.g., `git clone` instead of `ghq`).
