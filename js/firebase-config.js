// 아래 한 줄을 Firebase 콘솔에서 복사한 const firebaseConfig = { ... }; 로 통째로 바꿉니다. (README의 "여러 기기로 하기")
const firebaseConfig = null;

// 이 아래는 그대로 둡니다. 위의 값은 웹에 공개돼도 되는 값이고, 보안은 database.rules.json 이 맡습니다.
globalThis.SE_FIREBASE = { config: firebaseConfig };
