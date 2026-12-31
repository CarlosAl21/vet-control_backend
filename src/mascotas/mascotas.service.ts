import { getErrorMessage } from 'src/common/error-message';
import { Injectable, ForbiddenException, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { Requester, userAccess } from 'src/auth/user-access';
import { CreateMascotaDto } from './dto/create-mascota.dto';
import { UpdateMascotaDto } from './dto/update-mascota.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Mascota } from './entities/mascota.entity';
import { Repository, Equal } from 'typeorm';
import { Usuario } from 'src/usuarios/entities/usuario.entity';
import { Cliente } from 'src/clientes/entities/cliente.entity';

@Injectable()
export class MascotasService {
  constructor(
    @InjectRepository(Mascota) 
    private readonly mascotaRepository: Repository<Mascota>,
    @InjectRepository(Usuario)
    private readonly usuarioRepository: Repository<Usuario>,
    @InjectRepository(Cliente)
    private readonly clienteRepository: Repository<Cliente>,
  ) {
    console.log('Servicios de mascotas inicializados');
  }
  async create(createMascotaDto: CreateMascotaDto, empresaId: string | null) {
    if (!empresaId) {
      throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
    }
    try {
      // Staff register pets for their clients: the owner must be a cliente of the caller clinic.
      const { id_usuario, ...rest } = createMascotaDto;
      const cliente = await this.clienteRepository.findOne({
        where: { id_usuario: Equal(id_usuario), id_empresa: Equal(empresaId) },
      });
      if (!cliente) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const nuevaMascota = this.mascotaRepository.create({
        ...rest,
        id_usuario: { id_usuario } as Usuario,
      });
      return await this.mascotaRepository.save(nuevaMascota);
    } catch (error) {
      console.log('Error al crear la mascota', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al crear la mascota');
    }
  }

  findAll(empresaId: string) {
    return this.scopedQuery(empresaId).getMany();
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      return await this.findScoped(id, empresaId);
    } catch (error) {
      console.log('Error al buscar la mascota', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al buscar la mascota');
    }
  }

  async update(id: string, updateMascotaDto: UpdateMascotaDto, empresaId: string | null) {
    try {
      const mascota = await this.findScoped(id, empresaId);
      const { id_usuario: _ignored, ...rest } = updateMascotaDto as UpdateMascotaDto & {
        id_usuario?: unknown;
      };
      this.mascotaRepository.merge(mascota, rest);
      return await this.mascotaRepository.save(mascota);
    } catch (error) {
      console.log('Error al actualizar la mascota', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al actualizar la mascota');      
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const mascota = await this.findScoped(id, empresaId);
      return await this.mascotaRepository.remove(mascota);
    } catch (error) {
      console.log('Error al eliminar la mascota', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al eliminar la mascota');      
    }
  }
  
  async findByIdUser(id: string, requester: Requester){
    try {
      const access = userAccess(requester, id);
      if (!access) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const query = this.mascotaRepository
        .createQueryBuilder('mascota')
        .leftJoinAndSelect('mascota.id_usuario', 'usuario');
      if (access === 'staff') {
        query
          .innerJoin('usuario.clientes', 'cliente', 'cliente.id_empresa = :empresaId', {
            empresaId: requester.empresaId,
          })
          .where('usuario.id_usuario = :id', { id });
      } else {
        query.where('usuario.id_usuario = :id', { id });
      }
      const mascotas = await query.getMany();
      
      if (mascotas.length === 0) {
        throw new NotFoundException('No se encontraron mascotas para este usuario');
      }
      return mascotas;
    } catch (error) {
      console.log('Error al buscar las mascotas del usuario', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al buscar las mascotas del usuario'+ getErrorMessage(error));
    }
  }

  async findByUserEmail(email: string, requester: Requester){
    try {
      const user = await this.usuarioRepository.findOne({where: { email: email }});
      if (!user) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const access = userAccess(requester, user.id_usuario);
      if (!access) {
        throw new NotFoundException('Usuario no encontrado');
      }
      return await this.findByIdUser(user.id_usuario, requester);
    } catch (error) {
      console.log('Error al buscar las mascotas del usuario', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al buscar las mascotas del usuario'+ getErrorMessage(error));
    }
  }

  // Owner usuario must be a cliente of the clinic; the join is not selected and
  // getMany hydrates by primary key, so each mascota appears once.
  private scopedQuery(empresaId: string | null) {
    return this.mascotaRepository
      .createQueryBuilder('mascota')
      .leftJoinAndSelect('mascota.id_usuario', 'usuario')
      .innerJoin('usuario.clientes', 'cliente', 'cliente.id_empresa = :empresaId', { empresaId });
  }

  private async findScoped(id: string, empresaId: string | null) {
    const mascota = await this.scopedQuery(empresaId)
      .where('mascota.id_mascota = :id', { id })
      .getOne();
    if (!mascota) {
      throw new NotFoundException('Mascota no encontrada');
    }
    return mascota;
  }
}
