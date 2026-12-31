#!/usr/bin/env python3
"""Verify rendered frame grabs: not blank, not vertically striped."""
import sys
import numpy as np
from PIL import Image

fail = 0
for path in sys.argv[1:]:
    img = np.asarray(Image.open(path).convert("RGB"), dtype=np.float64)
    h, w, _ = img.shape
    std = img.std()
    # Stripe smear: columns nearly constant down their length while
    # neighbouring columns differ strongly.
    col_mean = img.mean(axis=0)
    within_col_std = img.std(axis=0).mean()
    between_col_std = col_mean.std()
    stripe_ratio = between_col_std / max(within_col_std, 1e-6)
    ok = std > 12 and stripe_ratio < 2.2
    print(f"{path}: {w}x{h} std={std:.1f} stripe_ratio={stripe_ratio:.2f} {'OK' if ok else 'FAIL'}")
    if not ok:
        fail += 1
sys.exit(1 if fail else 0)
