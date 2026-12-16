/**
 * cities.js — 全球城市数据库
 * ------------------------------------------------------------------
 * 用于：时区偏移（UTC）、经度（真太阳时地理时差）、纬度（南半球月令对冲）、
 *       DST 规则区（dstZone，供 data/dst.js 自动判定夏令时）。
 * 数据来源：IANA tzdata 时区规则 + GeoNames 地理坐标（开源数据）。
 * 覆盖各时区代表性城市，可按名称中/英文模糊搜索。
 * UMD 导出。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Cities = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [中文名, 英文名, 国家(中), 国家(英), UTC偏移, 经度, 纬度, dstZone]
  const CITIES = [
    ['北京', 'Beijing', '中国', 'China', 8, 116.4074, 39.9042, 'cn'],
    ['上海', 'Shanghai', '中国', 'China', 8, 121.4737, 31.2304, 'cn'],
    ['广州', 'Guangzhou', '中国', 'China', 8, 113.2644, 23.1291, 'cn'],
    ['深圳', 'Shenzhen', '中国', 'China', 8, 114.0579, 22.5431, 'cn'],
    ['成都', 'Chengdu', '中国', 'China', 8, 104.0665, 30.5728, 'cn'],
    ['武汉', 'Wuhan', '中国', 'China', 8, 114.3054, 30.5931, 'cn'],
    ['西安', "Xi'an", '中国', 'China', 8, 108.9398, 34.3416, 'cn'],
    ['哈尔滨', 'Harbin', '中国', 'China', 8, 126.6424, 45.7567, 'cn'],
    ['乌鲁木齐', 'Urumqi', '中国', 'China', 8, 87.6168, 43.8256, 'cn'],
    ['香港', 'Hong Kong', '中国', 'China', 8, 114.1694, 22.3193, 'hk'],
    ['台北', 'Taipei', '中国', 'China', 8, 121.5654, 25.0330, 'tw'],
    ['东京', 'Tokyo', '日本', 'Japan', 9, 139.6917, 35.6895, 'jp'],
    ['大阪', 'Osaka', '日本', 'Japan', 9, 135.5023, 34.6937, 'jp'],
    ['首尔', 'Seoul', '韩国', 'South Korea', 9, 126.9780, 37.5665, 'kr'],
    ['新加坡', 'Singapore', '新加坡', 'Singapore', 8, 103.8198, 1.3521, 'sg'],
    ['吉隆坡', 'Kuala Lumpur', '马来西亚', 'Malaysia', 8, 101.6869, 3.1390, 'my'],
    ['曼谷', 'Bangkok', '泰国', 'Thailand', 7, 100.5018, 13.7563, 'th'],
    ['雅加达', 'Jakarta', '印度尼西亚', 'Indonesia', 7, 106.8456, -6.2088, 'id'],
    ['新德里', 'New Delhi', '印度', 'India', 5.5, 77.2090, 28.6139, 'in'],
    ['孟买', 'Mumbai', '印度', 'India', 5.5, 72.8777, 19.0760, 'in'],
    ['迪拜', 'Dubai', '阿联酋', 'UAE', 4, 55.2708, 25.2048, 'ae'],
    ['德黑兰', 'Tehran', '伊朗', 'Iran', 3.5, 51.3890, 35.6892, 'ir'],
    ['莫斯科', 'Moscow', '俄罗斯', 'Russia', 3, 37.6173, 55.7558, 'ru'],
    ['伊斯坦布尔', 'Istanbul', '土耳其', 'Turkey', 3, 28.9784, 41.0082, 'tr'],
    ['开罗', 'Cairo', '埃及', 'Egypt', 2, 31.2357, 30.0444, 'eg'],
    ['约翰内斯堡', 'Johannesburg', '南非', 'South Africa', 2, 28.0473, -26.2041, 'za'],
    ['内罗毕', 'Nairobi', '肯尼亚', 'Kenya', 3, 36.8219, -1.2921, 'ke'],
    ['伦敦', 'London', '英国', 'United Kingdom', 0, -0.1276, 51.5074, 'gb'],
    ['巴黎', 'Paris', '法国', 'France', 1, 2.3522, 48.8566, 'eu'],
    ['柏林', 'Berlin', '德国', 'Germany', 1, 13.4050, 52.5200, 'eu'],
    ['罗马', 'Rome', '意大利', 'Italy', 1, 12.4964, 41.9028, 'eu'],
    ['马德里', 'Madrid', '西班牙', 'Spain', 1, -3.7038, 40.4168, 'eu'],
    ['里斯本', 'Lisbon', '葡萄牙', 'Portugal', 0, -9.1393, 38.7223, 'eu'],
    ['阿姆斯特丹', 'Amsterdam', '荷兰', 'Netherlands', 1, 4.9041, 52.3676, 'eu'],
    ['斯德哥尔摩', 'Stockholm', '瑞典', 'Sweden', 1, 18.0686, 59.3293, 'eu'],
    ['苏黎世', 'Zurich', '瑞士', 'Switzerland', 1, 8.5417, 47.3769, 'eu'],
    ['雅典', 'Athens', '希腊', 'Greece', 2, 23.7275, 37.9838, 'eu'],
    ['洛杉矶', 'Los Angeles', '美国', 'United States', -8, -118.2437, 34.0522, 'us'],
    ['旧金山', 'San Francisco', '美国', 'United States', -8, -122.4194, 37.7749, 'us'],
    ['西雅图', 'Seattle', '美国', 'United States', -8, -122.3321, 47.6062, 'us'],
    ['纽约', 'New York', '美国', 'United States', -5, -74.0060, 40.7128, 'us'],
    ['波士顿', 'Boston', '美国', 'United States', -5, -71.0589, 42.3601, 'us'],
    ['芝加哥', 'Chicago', '美国', 'United States', -6, -87.6298, 41.8781, 'us'],
    ['休斯敦', 'Houston', '美国', 'United States', -6, -95.3698, 29.7604, 'us'],
    ['迈阿密', 'Miami', '美国', 'United States', -5, -80.1918, 25.7617, 'us'],
    ['多伦多', 'Toronto', '加拿大', 'Canada', -5, -79.3832, 43.6532, 'ca'],
    ['温哥华', 'Vancouver', '加拿大', 'Canada', -8, -123.1207, 49.2827, 'ca'],
    ['墨西哥城', 'Mexico City', '墨西哥', 'Mexico', -6, -99.1332, 19.4326, 'mx'],
    ['圣保罗', 'Sao Paulo', '巴西', 'Brazil', -3, -46.6333, -23.5505, 'br'],
    ['里约热内卢', 'Rio de Janeiro', '巴西', 'Brazil', -3, -43.1729, -22.9068, 'br'],
    ['布宜诺斯艾利斯', 'Buenos Aires', '阿根廷', 'Argentina', -3, -58.3816, -34.6037, 'ar'],
    ['圣地亚哥', 'Santiago', '智利', 'Chile', -3, -70.6693, -33.4489, 'cl'],
    ['利马', 'Lima', '秘鲁', 'Peru', -5, -77.0428, -12.0464, 'pe'],
    ['悉尼', 'Sydney', '澳大利亚', 'Australia', 10, 151.2093, -33.8688, 'au-nsw'],
    ['墨尔本', 'Melbourne', '澳大利亚', 'Australia', 10, 144.9631, -37.8136, 'au-vic'],
    ['布里斯班', 'Brisbane', '澳大利亚', 'Australia', 10, 153.0251, -27.4698, 'au-ql'],
    ['珀斯', 'Perth', '澳大利亚', 'Australia', 8, 115.8605, -31.9505, 'au-wa'],
    ['奥克兰', 'Auckland', '新西兰', 'New Zealand', 12, 174.7633, -36.8485, 'nz'],
    ['惠灵顿', 'Wellington', '新西兰', 'New Zealand', 12, 174.7762, -41.2866, 'nz'],
    ['火奴鲁鲁', 'Honolulu', '美国', 'United States', -10, -157.8583, 21.3069, 'us-hi'],
    ['阿拉斯加', 'Anchorage', '美国', 'United States', -9, -149.9003, 61.2181, 'us']
  ].map(function (r) {
    return {
      nameZh: r[0], nameEn: r[1], countryZh: r[2], countryEn: r[3],
      tz: r[4], lng: r[5], lat: r[6], dstZone: r[7]
    };
  });

  /** 搜索城市：支持中/英文名称与国名模糊匹配 */
  function searchCity(query) {
    if (!query) return [];
    const q = query.trim().toLowerCase();
    return CITIES.filter(function (c) {
      return c.nameZh.toLowerCase().indexOf(q) >= 0 ||
             c.nameEn.toLowerCase().indexOf(q) >= 0 ||
             c.countryZh.toLowerCase().indexOf(q) >= 0 ||
             c.countryEn.toLowerCase().indexOf(q) >= 0;
    });
  }

  /** 获取默认城市（按名称精确匹配，找不到返回北京） */
  function getCity(name) {
    if (!name) return CITIES[0];
    const found = CITIES.filter(function (c) {
      return c.nameZh === name || c.nameEn === name;
    });
    return found[0] || CITIES[0];
  }

  return { CITIES: CITIES, searchCity: searchCity, getCity: getCity };
});
