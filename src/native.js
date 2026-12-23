// 안드로이드·iOS 앱 안에서 실행될 때만 쓰는 기능. 웹에서는 native가 null이다.
const cap = globalThis.Capacitor;
export const native = cap?.isNativePlatform?.() ? cap.Plugins : null;

/** 로그인 메일의 링크가 앱으로 돌아오는 주소. 수파베이스의 Redirect URLs에도 등록되어 있어야 한다. */
export const APP_LOGIN = 'com.okayasme.hanmunjang://login';

/** 저장 위치를 고르는 창을 열어 백업 파일을 쓴다. 저장했으면 true, 그냥 닫았으면 false. */
export const saveFile = async (name, text) => (await native.Backup.save({ name, text })).saved;
