// The interactive credentials Topia adds to every request from the app's iframe (query params, read by getCredentials).
// They identify the visitor, the world (urlSlug) and the asset they clicked to open the app (assetId, sceneDropId).
export interface Credentials {
  assetId: string;
  displayName: string;
  identityId: string;
  interactiveNonce: string;
  interactivePublicKey: string;
  profileId: string;
  sceneDropId: string;
  uniqueName: string;
  username: string;
  urlSlug: string;
  visitorId: number;
}
