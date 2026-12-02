/* Layover Logbook settings
   Paste your Supabase details between the quotes (Supabase: Project Settings > API Keys).
   The publishable (or "anon public") key is made to be public, so it is safe in this file.
   Never put the secret / service_role key here. */
window.LAYOVER_CONFIG = {
  supabaseUrl: "https://zzgtxastnmxzffygdkrg.supabase.co",   // e.g. "https://abcdefghijkl.supabase.co"
  supabaseKey: "sb_publishable_zdlCSLo3OOHr7GdWQmCHng_hpQCiYT-",   // e.g. "sb_publishable_..." or the long "anon public" key

  /* One-tap sign-in. Set to true only after the provider is switched on in
     Supabase > Authentication > Sign In / Providers (see STORE-RELEASE.md, "Sign in with Google and Apple").
     The iPhone app shows Google only when Apple is on too, as the App Store requires. */
  login: {
    google: false,
    apple: false
  },

  /* Pro subscription (payments by Paddle). Fill these in from your Paddle dashboard.
     All of these values are made to be public, so they are safe in this file.
     Never put a Paddle API key or webhook secret here. */
  pro: {
    monthlyPrice: "$1.99",      // shown on the upgrade screen; keep it the same as the price in Paddle
    yearlyPrice: "$14.99",
    paddleEnv: "production",    // a token starting with "test_" switches the app to Paddle's sandbox by itself
    paddleToken: "live_65eea25eda1a0487274d7d33bed",   // Paddle > Authentication > Client-side token ("live_..." or "test_...")
    paddleMonthlyId: "pri_01m77y1hvwrf421vjdt01wq0s6",        // Paddle > Catalog > your product > monthly price ID ("pri_...")
    paddleYearlyId: "pri_01m77y2y25qstp4g1hrq91795q",         // yearly price ID ("pri_...")
    manageUrl: ""               // Paddle > Checkout > Customer portal link, so subscribers can cancel or change card
  }
};
