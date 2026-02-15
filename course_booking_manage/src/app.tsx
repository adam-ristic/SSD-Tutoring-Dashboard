
import { createRoot } from 'react-dom/client'; 

if (!window._wpAntdProRootCreated) {
  window._wpAntdProRootCreated = false;
}

if (!document.getElementById('root') && !window._wpAntdProRootCreated) {
  const rootNode = document.createElement('div');
  rootNode.id = 'root';

  rootNode.style.cssText = `
    width: 100% !important;
    min-height: 100vh !important;
    margin: 0 !important;
    padding: 0 !important;
    box-sizing: border-box !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
    z-index: 9999 !important;
    position: relative !important;
  `;
  document.body.appendChild(rootNode);

  document.body.style.margin = 0;
  document.body.style.padding = 0;
  document.body.style.overflowX = 'hidden';
  const wpNativeElements = document.querySelectorAll(
    'header, footer, .wp-admin-bar, .wp-site-blocks, .wp-block-template-part, #wpadminbar, .wp-content'
  );
  wpNativeElements.forEach(el => el.style.display = 'none !important');
}

export function render(oldRender) {
 
  if (!window._wpAntdProRootCreated) {
    const rootDom = document.getElementById('root');
    if (rootDom) {
      window._wpAntdProRootCreated = true;
      console.log('AntD Pro Root实例创建成功，已解决#299重复创建报错');
    }
  }

  return oldRender();
}

import { LinkOutlined } from '@ant-design/icons';
import type { Settings as LayoutSettings } from '@ant-design/pro-components';
import { SettingDrawer } from '@ant-design/pro-components';
import type { RequestConfig, RunTimeLayoutConfig } from '@umijs/max';
import { history, Link } from '@umijs/max';
import React from 'react';
import {
  AvatarDropdown,
  AvatarName,
  Footer,
  Question,
  SelectLang,
} from '@/components';
import { currentUser as queryCurrentUser } from '@/services/ant-design-pro/api';
import defaultSettings from '../config/defaultSettings';
import { errorConfig } from './requestErrorConfig';
import '@ant-design/v5-patch-for-react-19';
import { getTokenFromUrl, saveToken, getStoredToken, getUserByToken } from '@/services/wpApi';

const isDev = process.env.NODE_ENV === 'development';

/**
 * @see https://umijs.org/docs/api/runtime-config#getinitialstate
 * */
export async function getInitialState(): Promise<{
  settings?: Partial<LayoutSettings>;
  currentUser?: API.CurrentUser;
  loading?: boolean;
  fetchUserInfo?: () => Promise<API.CurrentUser | undefined>;
}> {

  const urlToken = getTokenFromUrl();
  if (urlToken) {
 
    saveToken(urlToken);

    const url = new URL(window.location.href);
    url.searchParams.delete('token');
    window.history.replaceState({}, '', url.toString());
  }


  const storedToken = getStoredToken();


  const fetchUserInfo = async () => {
    try {

      if (storedToken) {
        const res = await getUserByToken(storedToken);

        if (res && res.data) {
          return {
            id: res.data.id,
            email: res.data.email,
            username: res.data.username,
            first_name: res.data.first_name,
            last_name: res.data.last_name,
            display_name: res.data.displayName,
            name: res.data.displayName || res.data.username,
            avatar: '', 
          };
        }
      }
    } catch (_error) {

      return undefined;
    }
  };


  const currentUser = await fetchUserInfo();
  
  return {
    fetchUserInfo,
    currentUser,
    settings: defaultSettings as Partial<LayoutSettings>,
  };
}


export const layout: RunTimeLayoutConfig = ({
  initialState,
  setInitialState,
}) => {
  return {
    actionsRender: () => [
      <Question key="doc" />,
      <SelectLang key="SelectLang" />,
    ],
    avatarProps: {
      src: initialState?.currentUser?.avatar,
      title: <AvatarName />,
      render: (_, avatarChildren) => {
        return <AvatarDropdown>{avatarChildren}</AvatarDropdown>;
      },
    },
    waterMarkProps: {
      content: initialState?.currentUser?.name,
    },
    footerRender: () => <Footer />,
    bgLayoutImgList: [
      {
        src: 'https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/D2LWSqNny4sAAAAAAAAAAAAAFl94AQBr',
        left: 85,
        bottom: 100,
        height: '303px',
      },
      {
        src: 'https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/C2TWRpJpiC0AAAAAAAAAAAAAFl94AQBr',
        bottom: -68,
        right: -45,
        height: '303px',
      },
      {
        src: 'https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/F6vSTbj8KpYAAAAAAAAAAAAAFl94AQBr',
        bottom: 0,
        left: 0,
        width: '331px',
      },
    ],
    links: [],
    menuHeaderRender: undefined,

    // unAccessible: <div>unAccessible</div>,

    childrenRender: (children) => {
      // if (initialState?.loading) return <PageLoading />;
      return (
        <>
          {children}
          {isDev && (
            <SettingDrawer
              disableUrlParams
              enableDarkTheme
              settings={initialState?.settings}
              onSettingChange={(settings) => {
                setInitialState((preInitialState) => ({
                  ...preInitialState,
                  settings,
                }));
              }}
            />
          )}
        </>
      );
    },
    ...initialState?.settings,
  };
};

/**
 * @name request 
 
 * @doc https://umijs.org/docs/max/request
 */
export const request: RequestConfig = {
  // baseURL: 'https://proapi.azurewebsites.net',
  // baseURL: 'http://127.0.0.1:8888',
  baseURL: 'https://api.unreachland.com',
  ...errorConfig,
};
