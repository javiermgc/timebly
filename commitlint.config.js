export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Commit bodies often carry long URLs and trailers.
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};
