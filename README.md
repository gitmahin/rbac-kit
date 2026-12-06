<div align="center">

<a href="https://github.com/gitmahin/rbac-kit">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/logo-dark.png">
    <img src="./public/logo.png" alt="RBAC Kit logo" width="350">
  </picture>
</a>

# RBAC Kit

<div align="center">

**Type-safe multi-tenant RBAC (Role-Based Access Control) for Node.js, designed to manage roles, permissions, and access control across isolated tenants and applications.**

[![npm version](https://img.shields.io/npm/v/@rbac-kit/node?style=for-the-badge&logo=npm&color=cb3837)](https://www.npmjs.com/package/@rbac-kit/node)
[![npm downloads](https://img.shields.io/npm/dm/@rbac-kit/node?style=for-the-badge&logo=npm&color=blue)](https://www.npmjs.com/package/@rbac-kit/node)
[![License](https://img.shields.io/github/license/gitmahin/rbac-kit?style=for-the-badge&color=green)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[![Stars](https://img.shields.io/github/stars/gitmahin/rbac-kit?style=flat-square&logo=github)](https://github.com/gitmahin/rbac-kit/stargazers)
[![Forks](https://img.shields.io/github/forks/gitmahin/rbac-kit?style=flat-square&logo=github)](https://github.com/gitmahin/rbac-kit/network/members)
[![Issues](https://img.shields.io/github/issues/gitmahin/rbac-kit?style=flat-square)](https://github.com/gitmahin/rbac-kit/issues)
[![Pull Requests](https://img.shields.io/github/issues-pr/gitmahin/rbac-kit?style=flat-square)](https://github.com/gitmahin/rbac-kit/pulls)
[![Last Commit](https://img.shields.io/github/last-commit/gitmahin/rbac-kit?style=flat-square)](https://github.com/gitmahin/rbac-kit/commits)

</div>

<br />

[**Documentation**](https://github.com/gitmahin/rbac-kit/tree/main/packages/node#readme) &nbsp;•&nbsp;
[**Report Bug**](https://github.com/gitmahin/rbac-kit/issues/new?template=bug_report.yaml) &nbsp;•&nbsp;
[**Request Feature**](https://github.com/gitmahin/rbac-kit/issues/new?template=feature_request.yaml)

<br />

<a href="https://github.com/gitmahin/rbac-kit/stargazers"><img src="https://img.shields.io/badge/%E2%AD%90_Star_this_repo-yellow?style=for-the-badge" alt="Star this repo" /></a>
<a href="https://github.com/gitmahin/rbac-kit/fork"><img src="https://img.shields.io/badge/%F0%9F%8D%B4_Fork-blue?style=for-the-badge" alt="Fork" /></a>

</div>

---

## Features

- **Roles and permissions** with single and bulk permission checks
- **Allow and Deny effects** on permissions, where Deny always overrides Allow (Only in HybridAdapter)
- **Pattern-based permission checks** for wildcard and resource-action matching
- **Policy-based access control** to group permissions into reusable policies
- **Role-based policy assignment** to manage permissions through roles
- **Direct user policy assignment** for user-specific access control
- **Role inheritance of permissions** through attached policies
- **Multi-tenant isolation** with flexible tenant identifiers (UUIDs, slugs, or any string)
- **Fully typed** API written in TypeScript
- **Tested** against a real Redis instance

## 🤝 Contributing

Contributions are welcome! If you find a bug, have a feature request, or want to improve the code, please open an issue or submit a pull request on the [GitHub repository](https://github.com/gitmahin/rbac-kit).

---

<div align="center">

Made with ❤️ by [gitmahin](https://github.com/gitmahin) · If this helped you, consider giving it a ⭐

</div>
