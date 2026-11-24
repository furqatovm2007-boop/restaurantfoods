Recorded voice for the welcome tour (public/welcome-guide.js).

1. One intro recording per language (played first, for the whole tour, after the visitor picks a language):
   intro-uz.m4a  intro-ru.m4a  intro-en.mp3   (public/_headers gives them audio/mp4 and audio/mpeg)
2. Without an intro file, the per-step recordings in concierge/ are used (see concierge/README.md);
   without those, the tour shows its typed words. No browser speech synthesis is used.
