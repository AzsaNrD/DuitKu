"use client";

import { useMemo } from "react";
import {
  GoalsClient,
  type GoalsGuestActions,
} from "@/app/(app)/goals/goals-client";
import {
  adjustGuestGoalSavings,
  computeGoalPaces,
  computeGoalsWithProgress,
  createGuestGoal,
  deleteGuestGoal,
  updateGuestGoal,
} from "@/lib/guest/goals";
import { computeWalletsWithBalances, useGuestData } from "@/lib/guest-store";

const ACTIONS: GoalsGuestActions = {
  createGoal: createGuestGoal,
  updateGoal: updateGuestGoal,
  deleteGoal: deleteGuestGoal,
  adjustGoalSavings: adjustGuestGoalSavings,
};

export default function GuestGoalsPage() {
  const data = useGuestData();
  const goals = useMemo(() => computeGoalsWithProgress(data), [data]);
  const wallets = useMemo(() => computeWalletsWithBalances(data), [data]);
  const { paces, paceUnit } = useMemo(
    () => computeGoalPaces(data, goals),
    [data, goals]
  );

  return (
    <GoalsClient
      goals={goals}
      wallets={wallets}
      paces={paces}
      paceUnit={paceUnit}
      guest={ACTIONS}
    />
  );
}
