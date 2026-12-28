package com.roadtothedunk.app;

/** Which sessions are planned on a day. Mirrors PLAN in index.html; test/plan_test.sh checks that they agree. */
final class Plan {
    static final String[] KEYS = {"plyo", "lift", "ball", "prac"};
    static final int[] GOALS = {4, 4, 6, 4};
    static final String[] FOCUS = {"shoot", "step", "def", "shoot", "step", "def", "shoot"};
    /** Rows are plyo, lift and practice, Monday to Sunday; "." means off. */
    private static final String[] NONE = {"HL.HL..", "LU.LU..", "xxxx..."};
    private static final String[] TUE = {"L.HL.H.", "U.LU.L.", "x.xxx.."};
    private static final String[] THU = {"HL..LH.", "LU..UL.", "xxx.x.."};
    private static final String[] BOTH = {"L.L.HL.", "U.U.LU.", "x.x.x.."};

    private Plan() {}

    static boolean isGame(int day, boolean tue, boolean thu) {
        return (day == 1 && tue) || (day == 3 && thu);
    }

    /** @param day 0 is Monday, 6 is Sunday */
    static boolean planned(String key, int day, boolean tue, boolean thu) {
        String[] p = tue ? (thu ? BOTH : TUE) : (thu ? THU : NONE);
        switch (key) {
            case "plyo": return p[0].charAt(day) != '.';
            case "lift": return p[1].charAt(day) != '.';
            case "ball": return day != 6;
            default: return isGame(day, tue, thu) || p[2].charAt(day) != '.';
        }
    }

    /** The week's goal for a session once the days marked off are taken out. */
    static int goal(int k, boolean tue, boolean thu, boolean[] off) {
        int n = 0;
        for (int d = 0; d < 7; d++) if (planned(KEYS[k], d, tue, thu) && !off[d]) n++;
        return Math.min(GOALS[k], n);
    }

    static String name(String key, boolean game) {
        switch (key) {
            case "plyo": return "Plyos";
            case "lift": return "Lifting";
            case "ball": return "Basketball";
            default: return game ? "Game" : "Practice";
        }
    }
}
