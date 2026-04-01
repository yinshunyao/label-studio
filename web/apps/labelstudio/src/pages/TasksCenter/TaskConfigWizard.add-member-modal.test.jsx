import React from "react";
import { render, screen } from "@testing-library/react";
import { AddMemberModal } from "./TaskConfigWizard";

describe("AddMemberModal", () => {
  test('should not render "智能推荐" button', () => {
    render(
      <AddMemberModal
        open
        onClose={() => {}}
        allUsers={[]}
        selectedUserIds={[]}
        onToggleUser={() => {}}
        onRemoveSelectedUser={() => {}}
        searchName=""
        onSearchNameChange={() => {}}
        onSearch={() => {}}
        onSearchKeyPress={() => {}}
        roleFilter=""
        onRoleFilterChange={() => {}}
        paginatedUsers={[]}
        currentPage={1}
        totalPages={1}
        onPageChange={() => {}}
        selectedUsersDisplay={[]}
        onConfirm={() => {}}
        taskManagers={[]}
        onSmartRecommend={() => {}}
        recommendLoading={false}
        canSmartRecommend={false}
      />,
    );

    expect(screen.queryByText("智能推荐")).toBeNull();
  });
});

