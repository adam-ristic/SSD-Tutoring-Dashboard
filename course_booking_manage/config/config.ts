// https://umijs.org/config/

import { join } from 'node:path';
import { defineConfig } from '@umijs/max';
import defaultSettings from './defaultSettings';
import proxy from './proxy';

import routes from './routes';

const { REACT_APP_ENV = 'dev' } = process.env;

/**
 * @name use public path
 * @description Deployment path. If deploying under a non-root directory, you need to configure this variable.
 * @doc https://umijs.org/docs/api/config#publicpath
 */
const PUBLIC_PATH: string = '/';

export default defineConfig({
  /**
   * @name enable hash mode
   * @description Adds a hash suffix to build outputs. Usually used for incremental deployment and avoiding browser cache issues.
   * @doc https://umijs.org/docs/api/config#hash
   */
  hash: true,

  // publicPath: PUBLIC_PATH,

  /**
   * @name compatibility settings
   * @description IE11 compatibility may not be perfect; you need to check all dependencies you use.
   * @doc https://umijs.org/docs/api/config#targets
   */
  // targets: {
  //   ie: 11,
  // },
  /**
   * @name route configuration. Files not included in routes will not be compiled.
   * @description Only supports configuration of path, component, routes, redirect, wrappers, and title.
   * @doc https://umijs.org/docs/guides/routes
   */
  // umi routes: https://umijs.org/docs/routing
  routes,
  /**
   * @name Theme configuration
   * @description Although called “theme”, it actually just sets LESS variables.
   * @doc antd theme configuration https://ant.design/docs/react/customize-theme-cn
   * @doc umi theme configuration https://umijs.org/docs/api/config#theme
   */
  // theme: { '@primary-color': '#1DA57A' }
  /**
   * @name Moment internationalization configuration
   * @description If you don’t need internationalization, enabling this reduces JS bundle size.
   * @doc https://umijs.org/docs/api/config#ignoremomentlocale
   */
  ignoreMomentLocale: true,
  /**
   * @name Proxy configuration
   * @description Allows your local server to proxy to your backend server so you can access server data.
   * @see Note: proxy only works during local development and not after build.
   * @doc Proxy introduction https://umijs.org/docs/guides/proxy
   * @doc Proxy configuration https://umijs.org/docs/api/config#proxy
   */
  proxy: proxy[REACT_APP_ENV as keyof typeof proxy],
  /**
   * @name Fast refresh configuration
   * @description A good hot reload component that preserves state during updates.
   */
  fastRefresh: true,
  //============== max plugin configs ===============
  /**
   * @name Data flow plugin
   * @@doc https://umijs.org/docs/max/data-flow
   */
  model: {},
  /**
   * Global initial data flow for sharing data between plugins
   * @description It can be used to store global data, such as user information or other global states. The global initial state is created at the very beginning of the entire Umi project.
   * @doc https://umijs.org/docs/max/data-flow#%E5%85%A8%E5%B1%80%E5%88%9D%E5%A7%8B%E7%8A%B6%E6%80%81
   */
  initialState: {},
  /**
   * @name layout plugin
   * @doc https://umijs.org/docs/max/layout-menu
   */
  title: 'Canada Online Tutoring',
  layout: {
    locale: true,
    ...defaultSettings,
  },
  /**
   * @name moment2dayjs plugin
   * @description Replace moment with dayjs in project.
   * @doc https://umijs.org/docs/max/moment2dayjs
   */
  moment2dayjs: {
    preset: 'antd',
    plugins: ['duration'],
  },
  /**
   * @name Internationalization plugin
   * @doc https://umijs.org/docs/max/i18n
   */
  locale: {
    // default zh-CN
    default: 'zh-CN',
    antd: true,
    // default true, when it is true, will use `navigator.language` overwrite default
    baseNavigator: true,
  },
  /**
   * @name antd plugin
   * @description Includes a built-in Babel import plugin.
   * @doc https://umijs.org/docs/max/antd#antd
   */
  antd: {
    appConfig: {},
    configProvider: {
      theme: {
        cssVar: true,
        token: {
          fontFamily: 'AlibabaSans, sans-serif',
        },
      },
    },
  },
  /**
   * @name Network request configuration
   * @description It provides a unified solution for network requests and error handling based on axios and ahooks’ useRequest.
   * @doc https://umijs.org/docs/max/request
   */
  request: {},
  /**
   * @name Permission plugin
   * @description An access/permission plugin based on initialState; you must enable initialState first.
   * @doc https://umijs.org/docs/max/access
   */
  access: {},
  /**
   * @name <head> additional scripts within it
   * @description Configure additional scripts in the <head> section.
   */
  headScripts: [
    // Fix the white screen issue on the first load.
    { src: join(PUBLIC_PATH, 'scripts/loading.js'), async: true },
  ],
  //================ Pro plugin configuration =================
  presets: ['umi-presets-pro'],
  /**
   * @name openAPI Plugin configuration
   * @description Generate the service layer and mocks based on the OpenAPI specification, which can reduce a lot of boilerplate code.
   * @doc https://pro.ant.design/zh-cn/docs/openapi/
   */
  openAPI: [
    {
      requestLibPath: "import { request } from '@umijs/max'",
      // Or use the online version.
      // schemaPath: "https://gw.alipayobjects.com/os/antfincdn/M%24jrzTTYJN/oneapi.json"
      schemaPath: join(__dirname, 'oneapi.json'),
      mock: false,
    },
    {
      requestLibPath: "import { request } from '@umijs/max'",
      schemaPath:
        'https://gw.alipayobjects.com/os/antfincdn/CA1dOm%2631B/openapi.json',
      projectName: 'swagger',
    },
  ],
  mock: {
    include: ['mock/**/*', 'src/pages/**/_mock.ts'],
  },
  /**
   * @name Enable mako
   * @description Use mako for fast development.
   * @doc https://umijs.org/docs/api/config#mako
   */
  mako: {},
  esbuildMinifyIIFE: true,
  requestRecord: {},
  exportStatic: false, // Disable Umi static HTML export to avoid conflicts with WordPress pages. The default setting is {}.
  mountElementId: 'root',
  // publicPath: '/wp-content/plugins/wp-react-account/build/',
  publicPath: '/',
});

