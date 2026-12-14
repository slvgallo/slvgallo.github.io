"""Integrate all cross terms over pair periods in beats (Python + mpmath)."""
from fractions import Fraction as Q
from functools import lru_cache
from itertools import combinations
from math import gcd
from mpmath import mp


def evaluate(digits):
    mp.dps = digits

    @lru_cache(None)
    def sine(turns):
        return mp.sinpi(2 * mp.mpf(turns.numerator) / turns.denominator)

    def cosine_integral(freq, shift, left, right):
        if freq == 0:
            turns = shift % 1
            return float(right-left) * mp.cospi(2 * mp.mpf(turns.numerator) / turns.denominator)
        difference = sine((freq*right + shift) % 1) - sine((freq*left + shift) % 1)
        return difference * freq.denominator / (2 * mp.pi * freq.numerator)

    def pair(i, j):
        period = i*j//gcd(i, j)
        total = mp.mpf(0)
        for a in range(0, period, i):
            for b in range(a//j*j, min(period, a+i), j):
                left, right = max(a,b), min(a+Q(i,4), b+Q(j,4))
                if left >= right:
                    continue
                for h,w in [(2048,2),(2044,-1),(2052,-1)]:
                    for g,v in [(2048,2),(2044,-1),(2052,-1)]:
                        u,z = Q(h,i),Q(g,j)
                        diff = cosine_integral(u-z,-u*a+z*b,left,right)
                        both = cosine_integral(u+z,-u*a-z*b,left,right)
                        total += w*v*(diff-both)/32
        return total/period

    pairs = [pair(i,j) for i,j in combinations(range(2,33),2)]
    threshold = mp.mpf('1e-25')
    above = sum(x > threshold for x in pairs)
    below = sum(x < -threshold for x in pairs)
    print(f'K_ij at threshold 1e-25: positive {above}, negative {below}, within threshold {len(pairs)-above-below}')
    cross = mp.fsum(pairs)
    power = (mp.mpf(93)/64 + 2*cross)/961
    print(f'{digits} decimal digits; {len(pairs)} pairs; ' +
          ' / '.join(mp.nstr(x,24) for x in (cross,power,mp.sqrt(power),10*mp.log10(power))))
    return power


if __name__ == '__main__':
    low = evaluate(32)
    high = evaluate(60)
    assert abs(low-high) < mp.mpf('1e-32')
