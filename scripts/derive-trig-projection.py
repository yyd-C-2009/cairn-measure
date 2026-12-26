#!/usr/bin/env python3
"""Derive the sin/cos approximations used by src/core/numeric/primitives.mbt.

The approximation is an *orthogonal projection* (least-squares polynomial) in
the integral inner product

        <f, g> = integral_{-1}^{1} f(u) g(u) du ,

NOT a Taylor truncation.  With a = pi/4 and u = r / a in [-1, 1], write

        sin(r) ~ sum_{k=0}^{N} b_k r^k ,   cos(r) ~ sum_{k=0}^{N} c_k r^k .

For the Legendre basis P_n (orthogonal on [-1, 1] with
<P_m, P_n> = 2/(2n+1) * delta_{mn}), the degree-N orthogonal projection of
f(u) = sin(a u) or cos(a u) is

        p(u) = sum_{n=0}^{N} c_n P_n(u),
        c_n  = <f, P_n> / <P_n, P_n>
             = (2n+1)/2 * integral_{-1}^{1} f(u) P_n(u) du .

By parity c_n = 0 for even n (sin) and odd n (cos).  The Legendre polynomial
is expanded in monomials of u by the recurrence

        P_0 = 1, P_1 = u, (n+1) P_{n+1} = (2n+1) u P_n - n P_{n-1},

and the u-monomials are converted to r-monomials with r = a u (b_k = d_k/a^k).
Doing the projection and the conversion at 80 decimal digits (mpmath) and only
then rounding to double keeps the truncation error (~1e-21) far below the
double rounding floor (~1e-16).  Evaluating in double via Horner and the
high-precision coefficients rounded to double is what the MoonBit code does.

This script is the reproducible source of the hardcoded constants in
primitives.mbt; it also prints the truncation error, the double evaluation error
on the reduced interval, and the Cody-Waite pi/2 reduction chunks.

Run:  python scripts/derive-trig-projection.py
Requires: mpmath (tested with 1.3.0).
"""

from __future__ import annotations

import math
import sys

try:
    import mpmath as mp
except ImportError:  # pragma: no cover
    sys.exit("需要 mpmath: pip install mpmath")

DEGREE = 15
DPS = 80
A = mp.pi / 4  # reduced interval [-a, a], a = pi/4


def legendre_monomials(n_max: int):
    """Rows P[n][k] = coefficient of u^k in the Legendre polynomial P_n(u)."""
    P = [[mp.mpf(1)], [mp.mpf(0), mp.mpf(1)]]
    for n in range(1, n_max):
        cur = [mp.mpf(0)] * (n + 2)
        for k, c in enumerate(P[n]):
            cur[k + 1] += (2 * n + 1) * c
        for k, c in enumerate(P[n - 1]):
            cur[k] -= n * c
        cur = [c / (n + 1) for c in cur]
        P.append(cur)
    return P


P = legendre_monomials(DEGREE)


def project(func_name: str, n_max: int = DEGREE):
    """Return (Legendre coefficients c_n, monomial-in-r coefficients b_k)."""
    if func_name == "sin":
        f = lambda u: mp.sin(A * u)
        parity = lambda n: n % 2 == 1
    else:
        f = lambda u: mp.cos(A * u)
        parity = lambda n: n % 2 == 0

    c = [mp.mpf(0)] * (n_max + 1)
    for n in range(n_max + 1):
        if not parity(n):
            continue
        # integral inner product <f, P_n>; mp.quad at 80 digits
        c[n] = (mp.mpf(2 * n + 1) / 2) * mp.quad(
            lambda u: f(u) * mp.legendre(n, u), [-1, 1]
        )

    # Legendre -> monomial in u
    mono_u = [mp.mpf(0)] * (n_max + 1)
    for n in range(n_max + 1):
        for k, pk in enumerate(P[n]):
            mono_u[k] += c[n] * pk
    # monomial in u -> monomial in r (u = r / a, so b_k = d_k / a^k)
    mono_r = [mono_u[k] / A**k for k in range(n_max + 1)]
    return c, mono_r


def eval_double(coeffs, x: float) -> float:
    """Horner in x^2; coeffs[j] multiplies x^(2j+offset)."""
    x2 = x * x
    acc = 0.0
    for v in reversed(coeffs):
        acc = acc * x2 + v
    return acc


def main() -> None:
    mp.mp.dps = DPS

    c_sin, b_sin = project("sin")
    c_cos, b_cos = project("cos")

    sin_coeffs = [float(b_sin[k]) for k in range(1, DEGREE + 1, 2)]
    cos_coeffs = [float(b_cos[k]) for k in range(0, DEGREE + 1, 2)]

    print("=" * 78)
    print("R2.1 trig: orthogonal projection onto Legendre polynomials")
    print("=" * 78)
    print(f"reduced interval r in [-pi/4, pi/4], u = r/a, a = pi/4 = {mp.nstr(A, 20)}")
    print(f"projection degree N = {DEGREE} (sin: odd n, cos: even n)")
    print("inner product <f,g> = integral_{-1}^{1} f(u) g(u) du")
    print("c_n = (2n+1)/2 * integral_{-1}^{1} f(u) P_n(u) du")
    print()

    print("Legendre projection coefficients c_n (high precision -> double):")
    print("  sin:")
    for n in range(1, DEGREE + 1, 2):
        print(f"    c[{n:2d}] = {mp.nstr(c_sin[n], 24):>28s}   double={float(c_sin[n])!r}")
    print("  cos:")
    for n in range(0, DEGREE + 1, 2):
        print(f"    c[{n:2d}] = {mp.nstr(c_cos[n], 24):>28s}   double={float(c_cos[n])!r}")
    print()

    print("Monomial coefficients in r (double, ready for MoonBit):")
    print("  sin(r) = r*(trig_sin_proj[0] + trig_sin_proj[1]*r^2 + ...):")
    print("    let trig_sin_proj : Array[Double] = [")
    print("      " + ", ".join(repr(v) for v in sin_coeffs))
    print("    ]")
    print("  cos(r) = trig_cos_proj[0] + trig_cos_proj[1]*r^2 + ...:")
    print("    let trig_cos_proj : Array[Double] = [")
    print("      " + ", ".join(repr(v) for v in cos_coeffs))
    print("    ]")
    print()

    # --- high precision truncation error over the reduced interval ---
    print("High-precision truncation error of the degree-%d projection:" % DEGREE)
    nsamp = 401
    max_sin_hp = mp.mpf(0)
    max_cos_hp = mp.mpf(0)
    for i in range(nsamp):
        r = -A + 2 * A * i / (nsamp - 1)
        ps = sum(b_sin[k] * r**k for k in range(DEGREE + 1))
        pc = sum(b_cos[k] * r**k for k in range(DEGREE + 1))
        max_sin_hp = max(max_sin_hp, abs(ps - mp.sin(r)))
        max_cos_hp = max(max_cos_hp, abs(pc - mp.cos(r)))
    print(f"  max |p_sin(r) - sin(r)| = {mp.nstr(max_sin_hp, 6)}")
    print(f"  max |p_cos(r) - cos(r)| = {mp.nstr(max_cos_hp, 6)}")
    print()

    # --- double Horner evaluation error over the reduced interval ---
    print("Double Horner evaluation error (coefficients rounded to double):")
    n_grid = 40001
    max_sin_d = 0.0
    max_cos_d = 0.0
    for i in range(n_grid):
        r = -math.pi / 4 + (math.pi / 2) * i / (n_grid - 1)
        es = abs(eval_double(sin_coeffs, r) * r - math.sin(r))
        ec = abs(eval_double(cos_coeffs, r) - math.cos(r))
        max_sin_d = max(max_sin_d, es)
        max_cos_d = max(max_cos_d, ec)
    print(f"  max |p_sin(r) - sin(r)| = {max_sin_d:.6e}  ({n_grid} points on [-pi/4, pi/4])")
    print(f"  max |p_cos(r) - cos(r)| = {max_cos_d:.6e}")
    print(f"  sin(0) = {eval_double(sin_coeffs, 0.0) * 0.0!r}, cos(0) = {eval_double(cos_coeffs, 0.0)!r}")
    print()

    # --- contrast with the Taylor truncation (shows this is NOT Taylor) ---
    print("Contrast with Taylor coefficients (-1)^m / k!, k = 2m+1 (sin), 2m (cos):")
    print("  sin: r^k projection-vs-Taylor difference")
    for k in range(1, DEGREE + 1, 2):
        t = ((-1) ** ((k - 1) // 2)) / math.factorial(k)
        print(f"    k={k:2d}  proj={float(b_sin[k])!r:>26s}  taylor={t!r:>26s}  diff={float(b_sin[k]) - t:+.3e}")
    print("  cos: r^k projection-vs-Taylor difference")
    for k in range(0, DEGREE + 1, 2):
        t = ((-1) ** (k // 2)) / math.factorial(k)
        print(f"    k={k:2d}  proj={float(b_cos[k])!r:>26s}  taylor={t!r:>26s}  diff={float(b_cos[k]) - t:+.3e}")
    print()

    # --- Cody-Waite pi/2 chunks for the argument reduction in primitives.mbt ---
    # Four leading chunks of <= 24 significant bits.  For |x| <= 2e9,
    # k <= ~1.3e9; c0 = 6588397 * 2^-22, so k*c0 is exact in double while
    # k < 2^53/6588397 ~= 1.37e9 (i.e. |x| < ~2.15e9).  The other chunks are
    # smaller / have fewer significant bits.  The subtractions are then exact
    # by Sterbenz, giving ~1e-16 reduction error in that range.
    print("Cody-Waite pi/2 reduction chunks (4 x 24 significant bits):")
    rem = mp.pi / 2
    chunks = []
    for _ in range(4):
        e = int(mp.floor(mp.log(rem, 2)))
        scale = mp.power(2, e - 23)
        m = int(mp.floor(rem / scale))
        h = mp.mpf(m) * scale
        chunks.append(h)
        rem -= h
    for j, h in enumerate(chunks):
        print(f"  trig_pio2_c{j} = {float(h)!r}   # {float(h).hex()}")
    print(f"  pi/2 - sum(chunks) = {mp.nstr(mp.pi / 2 - sum(chunks), 8)}")
    print(f"  two_over_pi = {2 / math.pi!r}")
    print()

    # --- double accuracy of the *full* reduction + quadrant + polynomial ---
    print("Full reduction + quadrant + polynomial, double vs high precision:")
    c = [float(h) for h in chunks]
    two_over_pi = 2 / math.pi

    def reduce_double(x: float):
        kf = x * two_over_pi
        k = int(kf)  # truncation toward zero, then round to nearest
        frac = kf - k
        if frac > 0.5:
            k += 1
        elif frac < -0.5:
            k -= 1
        kd = float(k)
        r = x - kd * c[0]
        r = r - kd * c[1]
        r = r - kd * c[2]
        r = r - kd * c[3]
        return k, r

    def my_sin(x: float) -> float:
        k, r = reduce_double(x)
        q = k % 4
        if q == 0:
            return eval_double(sin_coeffs, r) * r
        if q == 1:
            return eval_double(cos_coeffs, r)
        if q == 2:
            return -eval_double(sin_coeffs, r) * r
        return -eval_double(cos_coeffs, r)

    def my_cos(x: float) -> float:
        k, r = reduce_double(x)
        q = k % 4
        if q == 0:
            return eval_double(cos_coeffs, r)
        if q == 1:
            return -eval_double(sin_coeffs, r) * r
        if q == 2:
            return -eval_double(cos_coeffs, r)
        return eval_double(sin_coeffs, r) * r

    for lim in (20.0, 1.0e6, 1.0e9, 2.0e9, 1.0e10, 1.0e12, 1.0e15):
        max_s = 0.0
        max_c = 0.0
        n = 2001
        for i in range(n):
            x = lim * (2.0 * i / (n - 1) - 1.0)
            ms = mp.sin(mp.mpf(x))
            mc = mp.cos(mp.mpf(x))
            max_s = max(max_s, abs(my_sin(x) - float(ms)))
            max_c = max(max_c, abs(my_cos(x) - float(mc)))
        print(f"  |x| <= {lim:8.0e}: max |sin err| = {max_s:.3e}, max |cos err| = {max_c:.3e}")

    print()
    print("Special values (double):")
    for name, x in (
        ("pi/2", math.pi / 2),
        ("pi", math.pi),
        ("-pi/2", -math.pi / 2),
        ("pi/4", math.pi / 4),
    ):
        print(f"  x={name:6s}: sin={my_sin(x)!r}  cos={my_cos(x)!r}")


if __name__ == "__main__":
    main()
