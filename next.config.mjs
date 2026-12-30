export default {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingIncludes: {
    "/api/chat": ["./updated_data.csv"],
    "/api/schemes": ["./updated_data.csv"],
  },
  async redirects() {
    return ["axiom", "government", "emergency"].map((old, i) => ({
      source: "/" + old,
      destination: "/#" + ["health", "schemes", "emergency"][i],
      permanent: false,
    }));
  },
};
