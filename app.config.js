module.exports = ({ config }) => {
  if (process.env.npm_lifecycle_event !== 'build:web') return config;
  return {
    ...config,
    experiments: { ...config.experiments, baseUrl: '/starbuddy' },
  };
};
