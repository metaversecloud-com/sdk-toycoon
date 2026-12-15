import { VisitorInterface } from "@rtsdk/topia";
import { Visitor } from "./topiaInit.js";
import { Credentials, VisitorDataObjectType } from "../types/index.js";
import { DEFAULT_VISITOR_DATA } from "../constants.js";
import { standardizeError } from "./standardizeError.js";

/**
 * The visitor as an SDK object, without reading their data object. Visitor.create makes no API call; Visitor.get
 * (shouldGetVisitorDetails) fetches their details, such as isAdmin. Throws "Not in world" if they've left.
 */
export const getVisitorInstance = async (credentials: Credentials, shouldGetVisitorDetails = false) => {
  const { urlSlug, visitorId } = credentials;
  const visitor: VisitorInterface = shouldGetVisitorDetails
    ? await Visitor.get(visitorId, urlSlug, { credentials })
    : await Visitor.create(visitorId, urlSlug, { credentials });
  if (!visitor) throw "Not in world";
  return visitor;
};

/**
 * Guarantees the visitor's data object has every default field before anything updates it (see getVisitor).
 * isFirstVisit is true only for the request that created the record (the player's first-ever visit).
 */
export const ensureVisitorData = async (visitor: VisitorInterface, credentials: Credentials) => {
  const dataObject = ((await visitor.fetchDataObject()) || {}) as Partial<VisitorDataObjectType>;
  const lockId = `visitor_data_init_${credentials.profileId}_${Math.floor(Date.now() / 60000) * 60000}`;

  const missingDefaults = Object.fromEntries(
    Object.entries(DEFAULT_VISITOR_DATA).filter(
      ([key]) => dataObject[key as keyof VisitorDataObjectType] === undefined,
    ),
  );

  const isFirstVisit = Object.keys(dataObject).length === 0;
  if (isFirstVisit) {
    await visitor.setDataObject(DEFAULT_VISITOR_DATA, { lock: { lockId, releaseLock: true } });
  } else if (Object.keys(missingDefaults).length > 0) {
    await visitor.updateDataObject(missingDefaults, { lock: { lockId, releaseLock: true } });
  }

  return { visitorData: { ...DEFAULT_VISITOR_DATA, ...dataObject } as VisitorDataObjectType, isFirstVisit };
};

/**
 * Fetches the visitor and guarantees their data object has every default field before anything updates it.
 * - Empty record (first visit): setDataObject with DEFAULT_VISITOR_DATA
 * - Existing record missing fields: updateDataObject with only the missing defaults, so nothing already saved
 *   (booth ownership, placed decor, counters) is overwritten — setDataObject would wipe the whole record
 * Pass shouldGetVisitorDetails when you need visitor details such as isAdmin (uses Visitor.get).
 */
export const getVisitor = async (credentials: Credentials, shouldGetVisitorDetails = false) => {
  try {
    const visitor = await getVisitorInstance(credentials, shouldGetVisitorDetails);
    const { visitorData } = await ensureVisitorData(visitor, credentials);
    return { visitor, visitorData };
  } catch (error) {
    throw standardizeError(error);
  }
};
