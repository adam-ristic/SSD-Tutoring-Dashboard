/**
 * @name 
 * @see 
 * -------------------------------
 * The agent cannot take effect in the production environment
 * so there is no configuration of the production environment
 * For details, please see
 * https://pro.ant.design/docs/deploy
 *
 * @doc https://umijs.org/docs/guides/proxy
 */
export default {
 
  dev: {
 
    '/api/v1/': {
      
      target: 'https://api.unreachland.com', 
      changeOrigin: true, 
      secure: false, 
      pathRewrite: { '^': '' },
    
      logLevel: 'debug',
    },
  },
  /**
   * @name 
   * @doc https://github.com/chimurai/http-proxy-middleware
   */
  test: {
    '/api/v1/': {
      target: 'https://proapi.azurewebsites.net', 
      changeOrigin: true,
      secure: false,
      pathRewrite: { '^': '' },
    },
  },
  pre: {
    '/api/v1/': {
      target: 'your pre url',
      changeOrigin: true,
      secure: false,
      pathRewrite: { '^': '' },
    },
  },
};