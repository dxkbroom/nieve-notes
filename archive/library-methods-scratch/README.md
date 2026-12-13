# library-methods-scratch

Experiments for the "core library methods" assessment. Checked with the binary built from
origin/main (core library identical at 017ce1d and 37a81e8).

- probe/: user package. e01 (Option/Result combinators), e02 (Vec methods), e04 (traits), e05
  (iterator adapters), e07 (iterator effect bounds), e09 (user operations, effect-polymorphic map),
  e10 (a String method set written over four stand-in primitives). All check clean except two
  deliberate leftovers: e02 line 79 (no `add` through a bound) and e09 line 29 (a typo).
- blocked/: one case per language gap, each rejected by `nieve check`.
- use/: calls the methods added by core-lib.patch from a user package.
- core-lib.patch: edits to text.nv, outcome.nv, collections.nv and sem/core.rs (3 new hook names).
  The bundled package (nieve check crates/nieve_core_lib/nv) is clean with it applied, apart from
  the Option Hashable stub, which needs `pub` on nv::op::combine_hash.
