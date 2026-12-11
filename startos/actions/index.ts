import { primaryUrl } from '../primaryUrl'
import { sdk } from '../sdk'
import {
  createUiLoginKey,
  expireUiKeys,
  rotateUiPassword,
  showUiPassword,
  toggleAdminUi,
} from './adminUi'
import { certificateMode, certificateStatus } from './certificate'
import {
  approveRoutes,
  createAuthKey,
  deleteNode,
  expireNode,
  listNodes,
  registerDevice,
  renameNode,
} from './devices'
import { nodeCertificates } from './nodeCertificates'
import { dnsSettings, editPolicy, nodeExpiry } from './settings'
import { createUser, deleteUser, listUsers } from './users'

export const actions = sdk.Actions.of()
  .addAction(primaryUrl.action)
  .addAction(createUser)
  .addAction(listUsers)
  .addAction(deleteUser)
  .addAction(createAuthKey)
  .addAction(registerDevice)
  .addAction(listNodes)
  .addAction(renameNode)
  .addAction(expireNode)
  .addAction(deleteNode)
  .addAction(approveRoutes)
  .addAction(editPolicy)
  .addAction(dnsSettings)
  .addAction(nodeExpiry)
  .addAction(certificateMode)
  .addAction(certificateStatus)
  .addAction(nodeCertificates)
  .addAction(toggleAdminUi)
  .addAction(showUiPassword)
  .addAction(rotateUiPassword)
  .addAction(createUiLoginKey)
  .addAction(expireUiKeys)
