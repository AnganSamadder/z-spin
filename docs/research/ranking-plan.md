# Can a small ranking model make short search more useful?

This is an extra experiment designed after seeing the width and depth results. It changes only how Survival chooses between the finalists. The regular filter and the moves Z-Spin can execute stay fixed.

## Setup

Take up to six finalists after three locks. For each, score its best continuation two more locks ahead using a new width-six search. These extra searches know the same public pieces. If the preview runs out after the last lock, require space for every possible next spawn. Penalize a continuation that cannot finish. This teacher allocates width separately to each finalist and can still overlook the best first move.

Use a deterministic linear ridge regression. Center each group of features and teacher costs on the corresponding decision's mean. The learner therefore estimates differences between choices. Train only on groups with at least two distinct first moves. Measure whether the chosen first move agrees with the teacher and the mean teacher cost above the best available action. Report which decisions were excluded. Agreement alone cannot establish better play.

## Splits and selection

- Generate training decisions on 30,001–30,064 and validation decisions on 31,001–31,032, across surge and irregular. Collect every eighth decision after the first ten with at most 500 locks per game. Keep whole games together.
- Compare a small fixed ridge grid on the validation decisions. Choose the model with the smallest mean excess cost on validation. Freeze it before opening test seeds. No game success on those seeds will be used for selection.
- Report held-out decision metrics on 32,001–32,032. Separately run games from the start on 33,001–33,256. Primary question is the change in mean capped duration under irregular pressure versus the three-lock control. Also report surge, completion rates, the two-lock continuation teacher, and a conventional width-six five-lock search. Use the same 1,000-lock cap, paired seeds and timing caveats as the other pressure studies. No hidden bag draws, future hole locations or arrival times are provided to any planner.
