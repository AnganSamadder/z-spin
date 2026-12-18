# Frozen 2026-12-13 23:47 UTC

The primary rule is now-small. It rounds the four-level tree's predicted net rows, clipped at six in training, for the first post-lock packet only. Zero preserves the ordinary input. Its now-prior comparison predicts one row on every turn from the training mean 0.654435. The ordinary comparison is base. Use the [decision criteria](criteria.md) without further selection.

The combined SHA-256 values below bind each schedule, engine, fit and decision code before starting the 2,048-seed test.

```
confirm 6c81fc84fbf09978ec6b065aa110ebe9d54da26b80ccf33b4b6b8f1988b0b3bb
transfer a7d1b3fea1146fc7bf0458cbe63d8aeb30dee2ce24ea3ecb86d460389664f32f
zero 90308fc23e484af0e77d77a9052b2e7cc78b31ac8858a95f76f6ddbe4bd2f5dc
one 5e6579245623152b122ec914202917b4e15aeffc3971ce0254d6dfd1d55b7e03
features 9e6ca70fa54aa315a3aed0a37c98481daeb36564238d0703ecadcecaf37e79cd
```

## Worker assignment correction, 23:48 UTC

The one-opponent pool originally assigned every game to the first worker. Before reading any match outcomes, I stopped it, preserved all 28 completed files, and changed only the worker partition for odd pool sizes. The complete ordered job lists from before and after are identical, including arm ordering, seats, seed numbers and settings. The two partitions are disjoint, equal and exhaustive. Neither the score rule nor a policy changed. Updated schedule digests follow each plan's total and per-worker job counts.

```
confirm 12288 6144 feb4af54571092038ff8f4af67d6ebf6ce7437eb27070bceb0f08660f930dc2f
transfer 3072 1536 c546641934e06584931f9d94f4d98ba892bcfa4dbff98ad865003be24d8e776a
zero 1152 576 eb2b31e9db0d1b01196aeeec5a293bd47efe3d9b7d99b3a008e04b091559cebf
one 1152 576 60e0ba80adcef93afe94c1f9ac1dc7adecc8da652750dfbad8357e97942d4f3e
features 5376 2688 0467887304ec1c791d964bceee3e967b2f4618c71b83325ae48dc5e218cfd071
screen 3840 1920 64e29a01417f5c79c6b252a2ab5c51cbf4b461b0f1d12c4b3e1ad20a98913391
selection 7680 3840 a96a0e82ed69624c7bb8197dc999982103b13154b1cd51ac66d71988dd6d8974
```

## Additional diagnostic, 23:52 UTC

Before looking at confirmation scores, added a timing control on the first 1,024 of the same seeds. The prior control always supplies one hypothetical row. This diagnostic instead uses the four-bin histogram of rounded predictions from all training panels, including the last two positions of capped games because no outcomes are needed. A fixed rotation through quantiles, reset every game, selects a packet based only on lock count. This approximates how often the rule runs and preserves the mix of sizes while withholding opponent timing. It is a sensitivity check with no role in choosing a candidate or changing the primary criteria.
