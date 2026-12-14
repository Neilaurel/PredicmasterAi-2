import * as React from "react";
import { CouponItem, Prediction, MatchInfo } from "../types";

export function useCoupon(initialItems: CouponItem[] = []) {
  const [coupon, setCoupon] = React.useState<CouponItem[]>(initialItems);

  const addCouponItem = React.useCallback((prediction: Prediction, match: MatchInfo) => {
    setCoupon(prev => {
      if (prev.some(item => item.prediction.id === prediction.id)) return prev;
      return [...prev, { prediction, match }];
    });
  }, []);

  const removeCouponItem = React.useCallback((id: string) => {
    setCoupon(prev => prev.filter(item => item.prediction.id !== id));
  }, []);

  const clearCoupon = React.useCallback(() => {
    setCoupon([]);
  }, []);

  // Memoized coupon calculations for optimized performance
  const couponStats = React.useMemo(() => {
    const totalCouponOdd = coupon.reduce((acc, item) => acc * item.prediction.odd, 1);
    const combinedProb = coupon.reduce((acc, item) => acc * (item.prediction.confidence / 100), 1);
    const combinedConfidence = Math.round(combinedProb * 100);

    const expectedValue = combinedProb * totalCouponOdd;
    
    let riskLabel = 'Risque Faible';
    let riskColor = 'text-green-500';

    if (combinedProb < 0.15) {
      riskLabel = 'Risque Très Élevé';
      riskColor = 'text-red-500';
    } else if (combinedProb < 0.30) {
      riskLabel = 'Risque Élevé';
      riskColor = 'text-orange-500';
    } else if (combinedProb < 0.50) {
      riskLabel = 'Risque Modéré';
      riskColor = 'text-yellow-500';
    }

    return {
      totalCouponOdd,
      combinedProb,
      combinedConfidence,
      risk: {
        label: riskLabel,
        color: riskColor,
        expectedValue
      }
    };
  }, [coupon]);

  return {
    coupon,
    setCoupon,
    addCouponItem,
    removeCouponItem,
    clearCoupon,
    couponStats
  };
}
