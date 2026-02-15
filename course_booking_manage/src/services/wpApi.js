// src/services/wpApi.js
import { request } from '@umijs/max';

// 从URL获取Token
export function getTokenFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('token');
}

// 存储Token到localStorage
export function saveToken(token) {
  localStorage.setItem('wp_auth_token', token);
}

// 从localStorage获取Token
export function getStoredToken() {
  return localStorage.getItem('wp_auth_token');
}

// 清除Token
export function clearToken() {
  localStorage.removeItem('wp_auth_token');
}

// 通过Token获取用户信息（使用mobile/v1/me接口）
export async function getUserByToken(token) {
  return request('https://lightgrey-penguin-318605.hostingersite.com/wp-json/mobile/v1/me', {
    method: 'GET',
    headers: {
      'Authorization': `${token}`,
    },
  });
}
