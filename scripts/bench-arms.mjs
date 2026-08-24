/**
 * What the two arms are called in a report.
 *
 * The stored runs, their file names and the sweep's flags all key on `control`
 * and `model`, and renaming those would orphan every result on disk. But those
 * words say what an arm is *to the experiment*, not what it is: a reader wants
 * to know that one side is Claude given the repository, and the other is Claude
 * given the repository and the aa_demo Feature Model. Held here so that four
 * tables in three modules cannot end up calling them different things.
 */
const ARM_NAMES = { control: "claude + repo", model: "aa_demo" };

export const armName = (arm) => ARM_NAMES[arm] ?? arm;
