import { types } from "mobx-state-tree";
import { User } from "./Users";
import { StringOrNumberID } from "./types";
import { FF_DISABLE_GLOBAL_USER_FETCHING, isFF } from "../utils/feature-flags";

// Create a union type that can handle both user references and direct user objects
const UserOrReference = types.union({
  dispatcher: (snapshot) => {
    // If it's a full user object (has firstName, email, etc.), use User model
    if (snapshot && typeof snapshot === "object" && (snapshot.firstName || snapshot.email || snapshot.username)) {
      return User;
    }
    // Otherwise, it's a reference to a user ID
    return types.reference(User);
  },
  cases: {
    [User.name]: User,
    reference: types.reference(User),
  },
});

export const Assignee = types
  .model("Assignee", {
    id: StringOrNumberID,
    user: types.late(() => UserOrReference),
    review: types.maybeNull(types.enumeration(["accepted", "rejected", "fixed"])),
    reviewed: types.maybeNull(types.boolean),
    annotated: types.maybeNull(types.boolean),
  })
  .views((self) => ({
    get firstName() {
      return self.user.firstName;
    },
    get lastName() {
      return self.user.lastName;
    },
    get username() {
      return self.user.username;
    },
    get email() {
      return self.user.email;
    },
    get lastActivity() {
      return self.user.lastActivity;
    },
    get avatar() {
      return self.user.avatar;
    },
    get initials() {
      return self.user.initials;
    },
    get fullName() {
      return self.user.fullName;
    },
  }))
  .preProcessSnapshot((sn) => {
    let result = sn;

    if (typeof sn === "number") {
      result = {
        id: sn,
        user: sn,
        annotated: true,
        review: null,
        reviewed: false,
      };
    } else {
      const { user_id, user: userField, id: idField, annotated, review, reviewed, ...user } = sn;

      // 后端可能返回 user_id 或 user 作为用户 id；id 可能单独存在或与 user 一致
      const userId = user_id ?? userField;
      const id = idField ?? userId;

      // 当 API 已返回用户详情时直接嵌入 User 节点，避免仅 id 引用时 users 尚未加载导致 MST 解析失败
      const hasUserProperties = Object.keys(user).length > 0;
      const shouldEmbedUser =
        hasUserProperties && (isFF(FF_DISABLE_GLOBAL_USER_FETCHING) || user.first_name || user.username || user.email);
      result = {
        id: id ?? userId,
        user: shouldEmbedUser ? { id: userId, ...user } : (userId ?? user_id),
        annotated,
        review,
        reviewed,
      };
    }

    return result;
  });
