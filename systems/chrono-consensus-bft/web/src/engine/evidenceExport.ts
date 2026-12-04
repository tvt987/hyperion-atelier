import {
  PACEMAKER_BACKOFF_FACTOR,
  createGenesisValidators,
  injectByzantine,
  runRound,
  validateValidatorCount
} from './bftEngine';
import { deriveCometAddress, sha256Hex } from './crypto';
import type {
  DuplicateVoteEvidenceExport,
  EvidenceExportBundle,
  ExportEvidenceRequest,
  ProtocolInvariant
} from './types';

export function exportEvidenceBundle(request: ExportEvidenceRequest): EvidenceExportBundle {
  validateValidatorCount(request.validatorCount);
  const chainId = (request.chainId ?? 'chrono-bft-mainnet-1').trim() || 'chrono-bft-mainnet-1';
  const genesisValidators = createGenesisValidators(request.validatorCount, request.seed);
  const totalVotingPower = genesisValidators.reduce((acc, v) => acc + v.initialStake, 0);

  const evidenceExports: DuplicateVoteEvidenceExport[] = [];
  let quorumInvariant: ProtocolInvariant;

  if (request.equivocatingCount > 0) {
    const attack = injectByzantine({
      validatorCount: request.validatorCount,
      view: request.view,
      height: request.height,
      equivocatingCount: Math.min(request.equivocatingCount, request.validatorCount),
      targetLeader: request.targetLeader,
      attackType: 'EQUIVOCATION',
      networkDelayMs: 120,
      seed: request.seed
    });

    quorumInvariant = attack.postAttackRound.protocolInvariant;

    for (const proof of attack.fraudProofs) {
      evidenceExports.push({
        type: 'tendermint/DuplicateVoteEvidence',
        evidence_hash: proof.evidenceHash,
        validator_id: proof.validatorId,
        validator_power: proof.preSlashStake,
        total_voting_power: totalVotingPower,
        slash_bps: Math.round(proof.slashPercent * 100),
        burned_stake: proof.slashedStake,
        vote_a: proof.voteA,
        vote_b: proof.voteB
      });
    }
  } else {
    const clean = runRound({
      validatorCount: request.validatorCount,
      view: request.view,
      height: request.height,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 0,
      consecutiveTimeouts: 0,
      seed: request.seed
    });
    quorumInvariant = clean.protocolInvariant;
  }

  const cometValidators = genesisValidators.map((v) => ({
    address: deriveCometAddress(v.index, request.seed),
    pub_key: {
      type: 'tendermint/PubKeyBls12_381',
      value: v.blsPublicKey
    },
    power: String(v.initialStake),
    name: `${v.validatorId} ${v.moniker}`
  }));

  const canonicalPayload = JSON.stringify({
    chainId,
    validatorCount: request.validatorCount,
    view: request.view,
    height: request.height,
    evidenceCount: evidenceExports.length,
    evidenceHashes: evidenceExports.map((e) => e.evidence_hash)
  });

  return {
    formatVersion: 'cometbft-v0.38-hotstuff-v3.0',
    bundleChecksumSha256: sha256Hex(canonicalPayload),
    cometBftGenesis: {
      genesis_time: '2026-12-04T00:00:00Z',
      chain_id: chainId,
      initial_height: String(request.height),
      consensus_params: {
        block: {
          max_bytes: '22020096',
          max_gas: '-1'
        },
        evidence: {
          max_age_num_blocks: '100000',
          max_age_duration: '172800000000000',
          max_bytes: '1048576'
        },
        validator: {
          pub_key_types: ['bls12_381', 'ed25519']
        },
        hotstuff_bft: {
          pipeline_stages: 3,
          quorum_rule: '2f+1',
          pacemaker_backoff_factor: PACEMAKER_BACKOFF_FACTOR
        }
      },
      validators: cometValidators,
      app_state: {
        slashing: {
          slash_fraction_double_sign_min: '0.0500',
          slash_fraction_double_sign_max: '0.3300',
          tombstone_on_equivocation: true,
          evidence_count: evidenceExports.length
        }
      }
    },
    slashingEvidenceBundle: evidenceExports,
    quorumInvariant
  };
}
